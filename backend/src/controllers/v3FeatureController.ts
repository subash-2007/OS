import { Response } from 'express';
import { Types } from 'mongoose';
import { AcademicDocument } from '../models/AcademicDocument';
import { CalendarEntry } from '../models/CalendarEntry';
import { Circular } from '../models/Circular';
import { NotificationPreference } from '../models/NotificationPreference';
import { ITeacherTimetableEntry } from '../models/TeacherTimetable';
import {
  confirmPersonalTimetable,
  deletePersonalTimetable,
  getOrCreateNotificationPreference,
  getPersonalTimetableDashboard,
  uploadAndExtractPersonalTimetable,
} from '../services/personalTimetableService';
import { createOrLinkTaskWithDuplicateCheck } from '../services/taskService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

export const getMyPersonalTimetable = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const data = await getPersonalTimetableDashboard(req.user!._id);
    res.json({ success: true, data });
  }
);

export const uploadMyPersonalTimetable = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    if (!req.file) {
      throw new AppError('Timetable file (PDF/PNG/JPG) is required', 400, 'FILE_REQUIRED');
    }
    const draft = await uploadAndExtractPersonalTimetable({
      file: req.file,
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
    });
    await recordAuditLog({
      userId: req.user!._id,
      action: 'PERSONAL_TIMETABLE_UPLOADED',
      entityType: 'TeacherTimetable',
      entityId: draft._id,
      departmentId: req.user!.departmentId!,
      req,
    });
    res.status(201).json({ success: true, data: draft });
  }
);

export const confirmMyPersonalTimetable = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { entries, academicYear, semester } = req.body as {
      entries?: ITeacherTimetableEntry[];
      academicYear?: string | null;
      semester?: string | null;
    };
    const confirmed = await confirmPersonalTimetable({
      timetableId: String(req.params.id),
      teacherId: req.user!._id,
      entries,
      academicYear,
      semester,
    });
    await recordAuditLog({
      userId: req.user!._id,
      action: 'PERSONAL_TIMETABLE_CONFIRMED',
      entityType: 'TeacherTimetable',
      entityId: confirmed._id,
      departmentId: req.user!.departmentId!,
      req,
    });
    res.json({ success: true, data: confirmed });
  }
);

export const deleteMyPersonalTimetable = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const deleted = await deletePersonalTimetable(String(req.params.id), req.user!._id);
    res.json({ success: true, data: deleted });
  }
);

export const getMyNotificationPreferences = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const pref = await getOrCreateNotificationPreference(
      req.user!._id,
      req.user!.departmentId!
    );
    res.json({ success: true, data: pref });
  }
);

export const updateMyNotificationPreferences = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const allowed = [
      'dailyTimetableEnabled',
      'dailyTimetableTime',
      'workingDaysOnly',
      'sendOnHolidays',
      'emptyScheduleNotify',
      'whatsappEnabled',
      'emailEnabled',
      'inAppEnabled',
      'quietHoursStart',
      'quietHoursEnd',
    ] as const;

    const update: Record<string, unknown> = {};
    const body = req.body as Record<string, unknown>;
    for (const key of allowed) {
      if (body[key] !== undefined) update[key] = body[key];
    }

    const pref = await NotificationPreference.findOneAndUpdate(
      { teacherId: req.user!._id },
      { $set: update, $setOnInsert: { departmentId: req.user!.departmentId! } },
      { upsert: true, new: true }
    );
    res.json({ success: true, data: pref });
  }
);

export const createPersonalTask = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { title, description, category, priority, deadline } = req.body as {
      title: string;
      description?: string;
      category?: string;
      priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
      deadline?: string | null;
    };
    if (!title?.trim()) {
      throw new AppError('Task title is required', 400, 'VALIDATION_ERROR');
    }

    const result = await createOrLinkTaskWithDuplicateCheck({
      title: title.trim(),
      description,
      category: (category as never) || 'OTHER',
      priority: priority || 'MEDIUM',
      sourceType: 'MANUAL',
      createdBy: req.user!._id,
      departmentId: req.user!.departmentId!,
      deadline: deadline ? new Date(deadline) : null,
      teacherIds: [req.user!._id],
    });
    res.status(201).json({ success: true, data: result });
  }
);

export const createPersonalCalendarEvent = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { title, description, startDate, endDate, startTime, endTime, location, entryType } =
      req.body as {
        title: string;
        description?: string;
        startDate: string;
        endDate?: string;
        startTime?: string;
        endTime?: string;
        location?: string;
        entryType?: string;
      };
    if (!title?.trim() || !startDate) {
      throw new AppError('Title and startDate are required', 400, 'VALIDATION_ERROR');
    }

    const sourceId = new Types.ObjectId();
    const entry = await CalendarEntry.create({
      title: title.trim(),
      description,
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
      entryType: (entryType as never) || 'OTHER',
      sourceType: 'ACADEMIC_EVENT',
      sourceId,
      startDate: new Date(startDate),
      endDate: new Date(endDate || startDate),
      startTime,
      endTime,
      location,
      isAllDay: !startTime,
      status: 'ACTIVE',
    });

    res.status(201).json({ success: true, data: entry });
  }
);

export const deletePersonalCalendarEvent = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const deleted = await CalendarEntry.findOneAndUpdate(
      { _id: req.params.id, teacherId: req.user!._id },
      { status: 'CANCELLED' },
      { new: true }
    );
    if (!deleted) {
      throw new AppError('Calendar event not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, data: deleted });
  }
);

export const toggleCircularAction = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const actionIdx = parseInt(String(req.params.actionIndex), 10);
    const circular = await Circular.findOne({
      _id: req.params.id,
      departmentId: req.user!.departmentId!,
    });
    if (!circular) {
      throw new AppError('Circular not found', 404, 'NOT_FOUND');
    }
    if (!circular.actions || actionIdx < 0 || actionIdx >= circular.actions.length) {
      throw new AppError('Circular action not found', 404, 'ACTION_NOT_FOUND');
    }

    circular.actions[actionIdx].completed = !circular.actions[actionIdx].completed;
    const total = circular.actions.length;
    const done = circular.actions.filter((a) => a.completed).length;
    if (done === total && total > 0) {
      circular.status = 'COMPLETED';
    } else if (done > 0) {
      circular.status = 'IN_PROGRESS';
    }
    await circular.save();

    res.json({ success: true, data: circular });
  }
);

export const addSelectedDocumentTasks = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
    });
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }

    const { tasks } = req.body as {
      tasks: Array<{
        title: string;
        description?: string;
        taskCategory?: string;
        priority?: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
        deadline?: string | null;
      }>;
    };

    const createdTasks = [];
    for (const item of tasks ?? []) {
      if (!item.title?.trim()) continue;
      const resTask = await createOrLinkTaskWithDuplicateCheck({
        title: item.title.trim(),
        description: item.description,
        category: (item.taskCategory as never) || 'OTHER',
        priority: item.priority || 'MEDIUM',
        sourceType: 'DOCUMENT',
        sourceId: doc._id,
        createdBy: req.user!._id,
        departmentId: req.user!.departmentId!,
        deadline: item.deadline ? new Date(item.deadline) : null,
        teacherIds: [req.user!._id],
      });
      if (resTask.task) {
        createdTasks.push(resTask.task);
        if (!doc.relatedTaskIds.some((id: Types.ObjectId) => id.equals(resTask.task!._id))) {
          doc.relatedTaskIds.push(resTask.task._id);
        }
      }
    }
    await doc.save();

    res.status(201).json({ success: true, data: createdTasks });
  }
);

export const addSelectedDocumentEvents = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
    });
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }

    const { events } = req.body as {
      events: Array<{
        title: string;
        description?: string;
        eventDate: string;
        startTime?: string | null;
        endTime?: string | null;
        venue?: string | null;
      }>;
    };

    const createdEvents = [];
    for (const ev of events ?? []) {
      if (!ev.title?.trim() || !ev.eventDate) continue;
      const entry = await CalendarEntry.findOneAndUpdate(
        {
          teacherId: req.user!._id,
          sourceType: 'DOCUMENT',
          sourceId: doc._id,
          title: ev.title.trim(),
        },
        {
          title: ev.title.trim(),
          description: ev.description,
          teacherId: req.user!._id,
          departmentId: req.user!.departmentId!,
          entryType: 'DOCUMENT_EVENT',
          sourceType: 'DOCUMENT',
          sourceId: doc._id,
          startDate: new Date(ev.eventDate),
          endDate: new Date(ev.eventDate),
          startTime: ev.startTime ?? undefined,
          endTime: ev.endTime ?? undefined,
          location: ev.venue ?? undefined,
          isAllDay: !ev.startTime,
          status: 'ACTIVE',
        },
        { upsert: true, new: true }
      );
      createdEvents.push(entry);
    }

    res.status(201).json({ success: true, data: createdEvents });
  }
);
