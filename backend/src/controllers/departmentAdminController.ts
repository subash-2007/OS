import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Response } from 'express';
import { AcademicEvent } from '../models/AcademicEvent';
import { Circular } from '../models/Circular';
import { Department } from '../models/Department';
import { Notification } from '../models/Notification';
import { NotificationJob } from '../models/NotificationJob';
import { Task } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';
import { User } from '../models/User';
import { createOrLinkTaskWithDuplicateCheck } from '../services/taskService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

function generateInitialPassword(): string {
  return `Fac@${crypto.randomBytes(4).toString('hex')}`;
}

export const getDepartmentAdminDashboard = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;

    const [
      department,
      totalTeachers,
      activeTeachers,
      totalTasks,
      pendingTasks,
      completedTasks,
      overdueTasks,
      upcomingEvents,
      totalCirculars,
      recentTasks,
    ] = await Promise.all([
      Department.findById(departmentId),
      User.countDocuments({ departmentId, role: 'TEACHER' }),
      User.countDocuments({ departmentId, role: 'TEACHER', status: 'ACTIVE' }),
      Task.countDocuments({ departmentId }),
      Task.countDocuments({ departmentId, overallStatus: { $in: ['PENDING', 'IN_PROGRESS'] } }),
      Task.countDocuments({ departmentId, overallStatus: 'COMPLETED' }),
      Task.countDocuments({ departmentId, overallStatus: 'OVERDUE' }),
      AcademicEvent.countDocuments({
        departmentId,
        status: 'PUBLISHED',
        endDate: { $gte: new Date() },
      }),
      Circular.countDocuments({ departmentId }),
      Task.find({ departmentId })
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    // Enrich recent tasks with assignment completion counts
    const taskIds = recentTasks.map((t) => t._id);
    const assignments = await TaskAssignment.find({ taskId: { $in: taskIds } })
      .populate('teacherId', 'name email employeeId')
      .lean();

    const enrichedTasks = recentTasks.map((task) => {
      const taskAssignments = assignments.filter(
        (a) => a.taskId.toString() === task._id.toString()
      );
      const completedCount = taskAssignments.filter(
        (a) => a.assignmentStatus === 'COMPLETED'
      ).length;
      return {
        ...task,
        totalAssigned: taskAssignments.length,
        completedCount,
        assignments: taskAssignments,
      };
    });

    res.json({
      success: true,
      data: {
        department,
        stats: {
          totalTeachers,
          activeTeachers,
          totalTasks,
          pendingTasks,
          completedTasks,
          overdueTasks,
          upcomingEvents,
          totalCirculars,
        },
        recentTasks: enrichedTasks,
      },
    });
  }
);

export const listDepartmentTeachers = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
    const status = req.query.status as string | undefined;
    const search = (req.query.search as string | undefined)?.trim();

    const filter: Record<string, unknown> = {
      departmentId,
      role: 'TEACHER',
    };
    if (status) filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { employeeId: { $regex: search, $options: 'i' } },
      ];
    }

    const [teachers, total] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    res.json({
      success: true,
      data: {
        items: teachers,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  }
);

export const createDepartmentTeacher = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const {
      name,
      email,
      password,
      employeeId,
      designation,
      subjects,
      phoneNumber,
      whatsappNumber,
      whatsappConsent,
      status,
    } = req.body;

    const initialPassword = password || generateInitialPassword();
    const passwordHash = await bcrypt.hash(initialPassword, 12);

    const teacher = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: 'TEACHER',
      departmentId,
      employeeId,
      designation: designation || 'Assistant Professor',
      subjects: subjects ?? [],
      phoneNumber,
      whatsappNumber: whatsappNumber || phoneNumber,
      whatsappConsent: whatsappConsent ?? false,
      status: status ?? 'ACTIVE',
    });

    await recordAuditLog({
      userId: req.user!._id,
      action: 'TEACHER_CREATED',
      entityType: 'User',
      entityId: teacher._id,
      departmentId,
      newValue: { name: teacher.name, email: teacher.email, employeeId: teacher.employeeId },
      req,
    });

    res.status(201).json({
      success: true,
      data: {
        teacher,
        temporaryPassword: password ? undefined : initialPassword,
      },
    });
  }
);

export const updateDepartmentTeacher = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const { id } = req.params;

    const teacher = await User.findOne({ _id: id, departmentId, role: 'TEACHER' });
    if (!teacher) {
      throw new AppError('Teacher not found in your department', 404, 'NOT_FOUND');
    }

    const allowedFields = [
      'name',
      'employeeId',
      'designation',
      'subjects',
      'phoneNumber',
      'whatsappNumber',
      'whatsappConsent',
      'status',
    ] as const;

    const previousValue: Record<string, unknown> = {};
    const newValue: Record<string, unknown> = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        previousValue[field] = teacher[field];
        (teacher as unknown as Record<string, unknown>)[field] = req.body[field];
        newValue[field] = req.body[field];
      }
    }

    await teacher.save();

    await recordAuditLog({
      userId: req.user!._id,
      action: 'TEACHER_UPDATED',
      entityType: 'User',
      entityId: teacher._id,
      departmentId,
      previousValue,
      newValue,
      req,
    });

    res.json({ success: true, data: teacher });
  }
);

export const listDepartmentTasks = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt((req.query.limit as string) || '15', 10)));

    const [tasks, total] = await Promise.all([
      Task.find({ departmentId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('createdBy', 'name email')
        .lean(),
      Task.countDocuments({ departmentId }),
    ]);

    const taskIds = tasks.map((t) => t._id);
    const assignments = await TaskAssignment.find({ taskId: { $in: taskIds } })
      .populate('teacherId', 'name email employeeId')
      .lean();

    const items = tasks.map((task) => {
      const taskAssignments = assignments.filter(
        (a) => a.taskId.toString() === task._id.toString()
      );
      return {
        ...task,
        assignments: taskAssignments,
      };
    });

    res.json({
      success: true,
      data: {
        items,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  }
);

export const createDepartmentTask = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const { title, description, category, priority, deadline, startDate, teacherIds } = req.body as {
      title: string;
      description?: string;
      category?: string;
      priority?: 'HIGH' | 'MEDIUM' | 'LOW';
      deadline?: string | null;
      startDate?: string | null;
      teacherIds: string[];
    };

    const result = await createOrLinkTaskWithDuplicateCheck({
      title,
      description,
      category: (category as never) || 'OTHER',
      priority: priority || 'MEDIUM',
      sourceType: 'MANUAL',
      createdBy: req.user!._id,
      departmentId,
      startDate: startDate ? new Date(startDate) : new Date(),
      deadline: deadline ? new Date(deadline) : null,
      teacherIds,
    });

    if (!result.task) {
      throw new AppError('No valid active teachers found in your department', 400, 'INVALID_TEACHERS');
    }

    await recordAuditLog({
      userId: req.user!._id,
      action: result.duplicateDetected ? 'TASK_DUPLICATE_LINKED' : 'TASK_CREATED',
      entityType: 'Task',
      entityId: result.task._id,
      departmentId,
      newValue: {
        title: result.task.title,
        assignedCount: result.assignments.length,
        duplicateDetected: result.duplicateDetected,
      },
      req,
    });

    res.status(result.duplicateDetected ? 200 : 201).json({
      success: true,
      data: {
        task: result.task,
        assignments: result.assignments,
        duplicateDetected: result.duplicateDetected,
      },
    });
  }
);

export const listDepartmentNotificationJobs = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const jobs = await NotificationJob.find({ departmentId: req.user!.departmentId! })
      .populate('taskId', 'title deadline priority')
      .populate('teacherId', 'name email whatsappNumber')
      .sort({ scheduledAt: 1 })
      .limit(100)
      .lean();

    res.json({ success: true, data: jobs });
  }
);
