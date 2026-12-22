import { Response } from 'express';
import { AcademicEvent } from '../models/AcademicEvent';
import { CalendarEntry } from '../models/CalendarEntry';
import { Circular } from '../models/Circular';
import { Department } from '../models/Department';
import { Email } from '../models/Email';
import { Notification } from '../models/Notification';
import { Task } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';
import { DayOfWeek, Timetable } from '../models/Timetable';
import { getUnifiedTeacherCalendar } from '../services/calendarService';
import { cancelPendingRemindersForTeacher } from '../services/reminderService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

const JS_DAY_TO_ENUM: Record<number, DayOfWeek | undefined> = {
  1: 'MONDAY',
  2: 'TUESDAY',
  3: 'WEDNESDAY',
  4: 'THURSDAY',
  5: 'FRIDAY',
  6: 'SATURDAY',
};

export const getTeacherDashboard = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const teacherId = req.user!._id;
    const departmentId = req.user!.departmentId;

    const now = new Date();
    const todayEnum = JS_DAY_TO_ENUM[now.getDay()];

    const [
      department,
      assignments,
      notifications,
      upcomingEvents,
      todayTimetable,
      recentEmails,
      recentCirculars,
    ] = await Promise.all([
      departmentId ? Department.findById(departmentId) : null,
      TaskAssignment.find({ teacherId })
        .populate({
          path: 'taskId',
          select:
            'title description category priority sourceType deadline startDate overallStatus',
        })
        .sort({ createdAt: -1 })
        .lean(),
      Notification.find({ recipientId: teacherId })
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      departmentId
        ? AcademicEvent.find({
            departmentId,
            status: 'PUBLISHED',
            endDate: { $gte: now },
            $or: [{ targetAudience: 'ALL_FACULTY' }, { assignedTeacherIds: teacherId }],
          })
            .sort({ startDate: 1 })
            .limit(5)
            .lean()
        : [],
      todayEnum
        ? Timetable.find({
            teacherId,
            dayOfWeek: todayEnum,
            status: 'PUBLISHED',
          })
            .populate('subjectId', 'subjectCode subjectName')
            .populate('classId', 'className section')
            .sort({ startTime: 1 })
            .lean()
        : [],
      Email.find({ teacherId })
        .sort({ receivedAt: -1 })
        .limit(5)
        .select('senderName subject receivedAt category aiSummary')
        .lean(),
      departmentId
        ? Circular.find({ departmentId })
            .sort({ receivedDate: -1 })
            .limit(5)
            .select('title issuingAuthority receivedDate deadlines status version')
            .lean()
        : [],
    ]);

    const activeAssignments = assignments.filter((a) => a.taskId != null);
    const totalTasks = activeAssignments.length;
    const completedTasks = activeAssignments.filter(
      (a) => a.assignmentStatus === 'COMPLETED'
    ).length;
    const overdueTasks = activeAssignments.filter(
      (a) => a.assignmentStatus === 'OVERDUE'
    ).length;
    const pendingTasks = activeAssignments.filter((a) =>
      ['PENDING', 'IN_PROGRESS', 'AWAITING_CLARIFICATION'].includes(a.assignmentStatus)
    ).length;

    const upcomingDeadlines = activeAssignments
      .filter((a) => {
        const task = a.taskId as unknown as { deadline?: Date | null };
        return (
          task?.deadline &&
          a.assignmentStatus !== 'COMPLETED' &&
          a.assignmentStatus !== 'CANCELLED'
        );
      })
      .sort((a, b) => {
        const da = new Date((a.taskId as unknown as { deadline: Date }).deadline).getTime();
        const db = new Date((b.taskId as unknown as { deadline: Date }).deadline).getTime();
        return da - db;
      })
      .slice(0, 5);

    res.json({
      success: true,
      data: {
        department,
        stats: {
          totalTasks,
          pendingTasks,
          completedTasks,
          overdueTasks,
          upcomingEvents: upcomingEvents.length,
          newCirculars: recentCirculars.filter((c) => c.status === 'NEW' || c.status === 'ACTION_REQUIRED').length,
        },
        upcomingDeadlines,
        recentNotifications: notifications,
        unreadNotificationCount: notifications.filter((n) => !n.isRead).length,
        todayTimetable,
        upcomingEvents,
        recentEmails,
        recentCirculars,
      },
    });
  }
);

export const getTeacherAcademicCalendar = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId;
    if (!departmentId) {
      res.json({ success: true, data: [] });
      return;
    }

    const filter: Record<string, unknown> = {
      departmentId,
      status: 'PUBLISHED',
      $or: [
        { targetAudience: 'ALL_FACULTY' },
        { assignedTeacherIds: req.user!._id },
      ],
    };

    if (req.query.category) {
      filter.category = req.query.category;
    }
    if (req.query.academicYear) {
      filter.academicYear = req.query.academicYear;
    }
    if (req.query.semester) {
      filter.semester = req.query.semester;
    }

    const events = await AcademicEvent.find(filter)
      .populate('createdBy', 'name email')
      .populate('sourceDocumentId', 'originalName fileType createdAt')
      .sort({ startDate: 1 })
      .lean();

    res.json({ success: true, data: events });
  }
);

export const getMyTimetable = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const slots = await Timetable.find({
      teacherId: req.user!._id,
      status: 'PUBLISHED',
    })
      .populate('subjectId', 'subjectCode subjectName')
      .populate('classId', 'className section')
      .populate('semesterId', 'name')
      .sort({ dayOfWeek: 1, startTime: 1 })
      .lean();

    res.json({ success: true, data: slots });
  }
);

export const getMyCalendar = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const items = await getUnifiedTeacherCalendar(req.user!._id);
    res.json({ success: true, data: items });
  }
);

export const listMyTasks = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const teacherId = req.user!._id;
  const status = req.query.status as string | undefined;
  const view = req.query.view as string | undefined;
  const category = req.query.category as string | undefined;
  const priority = req.query.priority as string | undefined;
  const sourceType = req.query.sourceType as string | undefined;
  const search = (req.query.search as string | undefined)?.trim().toLowerCase();

  const filter: Record<string, unknown> = { teacherId };
  if (status) {
    filter.assignmentStatus = status;
  }

  const assignments = await TaskAssignment.find(filter)
    .populate({
      path: 'taskId',
      populate: { path: 'createdBy', select: 'name email' },
    })
    .sort({ createdAt: -1 })
    .lean();

  const now = new Date();
  const todayStr = now.toDateString();

  const filtered = assignments.filter((a) => {
    const task = a.taskId as unknown as {
      title?: string;
      description?: string;
      category?: string;
      priority?: string;
      sourceType?: string;
      deadline?: Date | null;
    } | null;
    if (!task) return false;

    if (category && task.category !== category) return false;
    if (priority && task.priority !== priority) return false;
    if (sourceType && task.sourceType !== sourceType) return false;
    if (
      search &&
      !task.title?.toLowerCase().includes(search) &&
      !task.description?.toLowerCase().includes(search)
    ) {
      return false;
    }

    if (view === 'TODAY') {
      return task.deadline ? new Date(task.deadline).toDateString() === todayStr : false;
    }
    if (view === 'UPCOMING') {
      return (
        task.deadline &&
        new Date(task.deadline) >= now &&
        a.assignmentStatus !== 'COMPLETED'
      );
    }
    if (view === 'PENDING') {
      return ['PENDING', 'IN_PROGRESS', 'AWAITING_CLARIFICATION'].includes(a.assignmentStatus);
    }
    if (view === 'COMPLETED') {
      return a.assignmentStatus === 'COMPLETED';
    }
    if (view === 'OVERDUE') {
      return a.assignmentStatus === 'OVERDUE';
    }
    if (view === 'HIGH_PRIORITY') {
      return task.priority === 'HIGH';
    }

    return true;
  });

  res.json({
    success: true,
    data: filtered,
  });
});

export const updateMyTaskAssignment = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const teacherId = req.user!._id;
    const { assignmentId } = req.params;
    const { assignmentStatus, progressPercentage, remarks } = req.body as {
      assignmentStatus?:
        | 'PENDING'
        | 'IN_PROGRESS'
        | 'COMPLETED'
        | 'OVERDUE'
        | 'CANCELLED'
        | 'AWAITING_CLARIFICATION';
      progressPercentage?: number;
      remarks?: string;
    };

    const assignment = await TaskAssignment.findOne({ _id: assignmentId, teacherId });
    if (!assignment) {
      throw new AppError('Task assignment not found', 404, 'NOT_FOUND');
    }

    const previousStatus = assignment.assignmentStatus;

    if (assignmentStatus !== undefined) {
      assignment.assignmentStatus = assignmentStatus;
      if (assignmentStatus === 'COMPLETED') {
        assignment.progressPercentage = 100;
        assignment.completedAt = new Date();
      } else {
        assignment.completedAt = null;
      }
    }

    if (progressPercentage !== undefined && assignmentStatus !== 'COMPLETED') {
      assignment.progressPercentage = progressPercentage;
    }

    if (remarks !== undefined) {
      assignment.remarks = remarks;
    }

    await assignment.save();

    if (
      assignment.assignmentStatus === 'COMPLETED' ||
      assignment.assignmentStatus === 'CANCELLED'
    ) {
      await cancelPendingRemindersForTeacher(assignment.taskId, teacherId);
    }

    // Sync teacher's calendar entry for this task
    await CalendarEntry.findOneAndUpdate(
      {
        teacherId,
        sourceType: 'TASK',
        sourceId: assignment.taskId,
      },
      {
        status: assignment.assignmentStatus === 'COMPLETED' ? 'COMPLETED' : 'ACTIVE',
      }
    );

    // Recalculate overall task status based on all teachers' independent assignments
    const allAssignments = await TaskAssignment.find({ taskId: assignment.taskId });
    const allCompleted =
      allAssignments.length > 0 &&
      allAssignments.every((a) => a.assignmentStatus === 'COMPLETED');
    const anyInProgressOrCompleted = allAssignments.some((a) =>
      ['IN_PROGRESS', 'COMPLETED'].includes(a.assignmentStatus)
    );

    if (allCompleted) {
      await Task.findByIdAndUpdate(assignment.taskId, { overallStatus: 'COMPLETED' });
    } else if (anyInProgressOrCompleted) {
      await Task.findByIdAndUpdate(assignment.taskId, { overallStatus: 'IN_PROGRESS' });
    }

    await recordAuditLog({
      userId: teacherId,
      action: 'TASK_ASSIGNMENT_UPDATED',
      entityType: 'TaskAssignment',
      entityId: assignment._id,
      departmentId: assignment.departmentId,
      previousValue: { assignmentStatus: previousStatus },
      newValue: {
        assignmentStatus: assignment.assignmentStatus,
        progressPercentage: assignment.progressPercentage,
      },
      req,
    });

    const populated = await TaskAssignment.findById(assignment._id).populate('taskId');
    res.json({ success: true, data: populated });
  }
);
