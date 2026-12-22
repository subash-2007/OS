import fs from 'fs';
import { Response } from 'express';
import { AcademicDocument } from '../models/AcademicDocument';
import { AcademicEvent } from '../models/AcademicEvent';
import { AcademicYear } from '../models/AcademicYear';
import { ClassSection } from '../models/ClassSection';
import { Notification } from '../models/Notification';
import { Semester } from '../models/Semester';
import { Subject } from '../models/Subject';
import { TeacherAssignment } from '../models/TeacherAssignment';
import { DayOfWeek, Timetable } from '../models/Timetable';
import { User } from '../models/User';
import {
  findTimetableConflict,
  syncAcademicEventToTeachers,
  toMinutes,
} from '../services/academicService';
import {
  importAcademicCalendarPdf,
  publishApprovedCalendarEvents,
} from '../services/calendarPdfService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

// --- Academic Years ---
export const listAcademicYears = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const items = await AcademicYear.find({ departmentId: req.user!.departmentId! }).sort({
    startDate: -1,
  });
  res.json({ success: true, data: items });
});

export const createAcademicYear = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { name, startDate, endDate, status } = req.body;
  const item = await AcademicYear.create({
    name,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    status: status || 'ACTIVE',
    departmentId: req.user!.departmentId!,
  });
  res.status(201).json({ success: true, data: item });
});

// --- Semesters ---
export const listSemesters = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const items = await Semester.find({ departmentId: req.user!.departmentId! })
    .populate('academicYearId', 'name')
    .sort({ startDate: -1 });
  res.json({ success: true, data: items });
});

export const createSemester = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { name, academicYearId, startDate, endDate, status } = req.body;
  const item = await Semester.create({
    name,
    academicYearId,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    status: status || 'ACTIVE',
    departmentId: req.user!.departmentId!,
  });
  res.status(201).json({ success: true, data: item });
});

// --- Classes & Sections ---
export const listClasses = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const items = await ClassSection.find({ departmentId: req.user!.departmentId! })
    .populate('academicYearId', 'name')
    .populate('semesterId', 'name')
    .sort({ className: 1, section: 1 });
  res.json({ success: true, data: items });
});

export const createClass = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { className, section, academicYearId, semesterId } = req.body;
  const item = await ClassSection.create({
    className,
    section,
    academicYearId,
    semesterId,
    departmentId: req.user!.departmentId!,
  });
  res.status(201).json({ success: true, data: item });
});

// --- Subjects ---
export const listSubjects = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const items = await Subject.find({ departmentId: req.user!.departmentId! })
    .populate('semesterId', 'name')
    .populate('classId', 'className section')
    .sort({ subjectCode: 1 });
  res.json({ success: true, data: items });
});

export const createSubject = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { subjectCode, subjectName, semesterId, classId } = req.body;
  const item = await Subject.create({
    subjectCode,
    subjectName,
    semesterId,
    classId: classId || null,
    departmentId: req.user!.departmentId!,
  });
  res.status(201).json({ success: true, data: item });
});

// --- Teacher Allocations ---
export const listTeacherAllocations = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const items = await TeacherAssignment.find({ departmentId: req.user!.departmentId! })
      .populate('teacherId', 'name email employeeId')
      .populate('subjectId', 'subjectCode subjectName')
      .populate('classId', 'className section')
      .populate('semesterId', 'name')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: items });
  }
);

export const createTeacherAllocation = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const { teacherId, subjectId, classId, academicYearId, semesterId } = req.body;

    const teacher = await User.findOne({ _id: teacherId, departmentId, role: 'TEACHER' });
    if (!teacher) {
      throw new AppError('Teacher not found in your department', 404, 'NOT_FOUND');
    }

    const item = await TeacherAssignment.create({
      teacherId,
      subjectId,
      classId,
      academicYearId,
      semesterId,
      departmentId,
    });
    res.status(201).json({ success: true, data: item });
  }
);

export const deleteTeacherAllocation = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const deleted = await TeacherAssignment.findOneAndDelete({
      _id: req.params.id,
      departmentId: req.user!.departmentId!,
    });
    if (!deleted) {
      throw new AppError('Allocation not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, message: 'Allocation removed' });
  }
);

// --- Overall Academic Calendar Events ---
export const listAdminAcademicEvents = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const filter: Record<string, unknown> = { departmentId: req.user!.departmentId! };
    if (req.query.status) filter.status = req.query.status;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.academicYear) filter.academicYear = req.query.academicYear;
    if (req.query.semester) filter.semester = req.query.semester;

    const items = await AcademicEvent.find(filter)
      .populate('createdBy', 'name email')
      .populate('assignedTeacherIds', 'name email')
      .populate('sourceDocumentId', 'originalName fileType createdAt')
      .sort({ startDate: 1 });
    res.json({ success: true, data: items });
  }
);

export const createAcademicEvent = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const {
      title,
      description,
      category,
      startDate,
      endDate,
      startTime,
      endTime,
      isAllDay,
      academicYear,
      semester,
      venue,
      targetAudience,
      assignedTeacherIds,
    } = req.body;

    const event = await AcademicEvent.create({
      title,
      description,
      category: category || 'ACADEMIC_ACTIVITY',
      startDate: new Date(startDate),
      endDate: new Date(endDate || startDate),
      startTime: startTime ?? null,
      endTime: endTime ?? null,
      isAllDay: isAllDay ?? !startTime,
      academicYear,
      semester,
      venue,
      targetAudience: targetAudience || 'ALL_FACULTY',
      assignedTeacherIds: assignedTeacherIds || [],
      sourceType: 'MANUAL',
      verificationStatus: 'APPROVED',
      publishedAt: new Date(),
      departmentId,
      createdBy: req.user!._id,
      status: 'PUBLISHED',
    });

    const syncResult = await syncAcademicEventToTeachers(event, false);

    await recordAuditLog({
      userId: req.user!._id,
      action: 'ACADEMIC_EVENT_CREATED',
      entityType: 'AcademicEvent',
      entityId: event._id,
      departmentId,
      newValue: { title: event.title, category: event.category },
      req,
    });

    res.status(201).json({
      success: true,
      data: {
        event,
        sync: syncResult,
      },
    });
  }
);

export const updateAcademicEvent = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const event = await AcademicEvent.findOne({ _id: req.params.id, departmentId });
    if (!event) {
      throw new AppError('Academic event not found', 404, 'NOT_FOUND');
    }

    const fields = [
      'title',
      'description',
      'category',
      'startTime',
      'endTime',
      'isAllDay',
      'academicYear',
      'semester',
      'venue',
      'targetAudience',
      'assignedTeacherIds',
      'verificationStatus',
      'needsDateVerification',
      'status',
    ] as const;

    for (const f of fields) {
      if (req.body[f] !== undefined) {
        (event as unknown as Record<string, unknown>)[f] = req.body[f];
      }
    }
    if (req.body.startDate) event.startDate = new Date(req.body.startDate);
    if (req.body.endDate) event.endDate = new Date(req.body.endDate);
    event.updatedBy = req.user!._id;

    if (event.status === 'PUBLISHED' && !event.publishedAt) {
      event.publishedAt = new Date();
    }

    event.updateHistory.push({
      updatedBy: req.user!._id,
      updatedAt: new Date(),
      summary:
        event.status === 'CANCELLED'
          ? 'Cancelled by Department Admin'
          : 'Updated by Department Admin',
    });

    await event.save();
    const syncResult = await syncAcademicEventToTeachers(event, true);

    await recordAuditLog({
      userId: req.user!._id,
      action: event.status === 'CANCELLED' ? 'ACADEMIC_EVENT_CANCELLED' : 'ACADEMIC_EVENT_UPDATED',
      entityType: 'AcademicEvent',
      entityId: event._id,
      departmentId,
      newValue: { title: event.title, status: event.status, verificationStatus: event.verificationStatus },
      req,
    });

    res.json({ success: true, data: { event, sync: syncResult } });
  }
);

export const cancelAcademicEvent = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const event = await AcademicEvent.findOne({ _id: req.params.id, departmentId });
    if (!event) {
      throw new AppError('Academic event not found', 404, 'NOT_FOUND');
    }

    if (event.status === 'DRAFT') {
      event.verificationStatus = 'REJECTED';
    }
    event.status = 'CANCELLED';
    event.updatedBy = req.user!._id;
    event.updateHistory.push({
      updatedBy: req.user!._id,
      updatedAt: new Date(),
      summary: 'Cancelled by Department Admin',
    });
    await event.save();

    const syncResult = await syncAcademicEventToTeachers(event, true);

    await recordAuditLog({
      userId: req.user!._id,
      action: 'ACADEMIC_EVENT_CANCELLED',
      entityType: 'AcademicEvent',
      entityId: event._id,
      departmentId,
      newValue: { title: event.title, status: 'CANCELLED' },
      req,
    });

    res.json({ success: true, data: { event, sync: syncResult } });
  }
);

export const importOfficialCalendarPdf = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const file = req.file;
    if (!file) {
      throw new AppError('Please upload an academic calendar PDF file', 400, 'NO_FILE');
    }

    const { academicYear, semester } = req.body as {
      academicYear?: string;
      semester?: string;
    };

    const result = await importAcademicCalendarPdf({
      file,
      adminId: req.user!._id,
      departmentId: req.user!.departmentId!,
      academicYear,
      semester,
    });

    await recordAuditLog({
      userId: req.user!._id,
      action: 'OFFICIAL_CALENDAR_PDF_IMPORTED',
      entityType: 'AcademicDocument',
      entityId: result.document._id,
      departmentId: req.user!.departmentId!,
      newValue: {
        fileName: result.document.originalName,
        duplicateDocument: result.duplicateDocument,
        extractedCount: result.draftEvents.length,
      },
      req,
    });

    res.status(result.duplicateDocument ? 200 : 201).json({ success: true, data: result });
  }
);

export const publishOfficialCalendarEvents = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { eventIds } = req.body as { eventIds: string[] };
    if (!Array.isArray(eventIds) || eventIds.length === 0) {
      throw new AppError('Select at least one event to approve and publish', 400, 'VALIDATION_ERROR');
    }

    const result = await publishApprovedCalendarEvents({
      eventIds,
      departmentId: req.user!.departmentId!,
      adminId: req.user!._id,
    });

    await recordAuditLog({
      userId: req.user!._id,
      action: 'OFFICIAL_CALENDAR_PUBLISHED',
      entityType: 'AcademicEvent',
      departmentId: req.user!.departmentId!,
      newValue: {
        publishedCount: result.publishedCount,
        affectedTeacherCount: result.affectedTeacherCount,
      },
      req,
    });

    res.json({ success: true, data: result });
  }
);

export const listCalendarSourceDocuments = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const linkedDocIds = await AcademicEvent.distinct('sourceDocumentId', {
      departmentId: req.user!.departmentId!,
      sourceDocumentId: { $ne: null },
    });

    const docs = await AcademicDocument.find({
      _id: { $in: linkedDocIds },
      departmentId: req.user!.departmentId!,
    })
      .sort({ createdAt: -1 })
      .select('name originalName fileType fileSize processingStatus aiSummary createdAt');

    res.json({ success: true, data: docs });
  }
);

export const downloadCalendarSourceDocument = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.docId,
      departmentId: req.user!.departmentId!,
    });
    if (!doc || !fs.existsSync(doc.filePath)) {
      throw new AppError('Source academic calendar PDF not found', 404, 'NOT_FOUND');
    }
    res.sendFile(doc.filePath);
  }
);

// --- Timetable Management ---
export const listDepartmentTimetable = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const filter: Record<string, unknown> = { departmentId: req.user!.departmentId! };
    if (req.query.teacherId) filter.teacherId = req.query.teacherId;
    if (req.query.semesterId) filter.semesterId = req.query.semesterId;

    const items = await Timetable.find(filter)
      .populate('teacherId', 'name email employeeId')
      .populate('subjectId', 'subjectCode subjectName')
      .populate('classId', 'className section')
      .populate('semesterId', 'name')
      .sort({ dayOfWeek: 1, startTime: 1 });

    res.json({ success: true, data: items });
  }
);

export const createTimetableSlot = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const {
      teacherId,
      subjectId,
      classId,
      academicYearId,
      semesterId,
      dayOfWeek,
      startTime,
      endTime,
      classroom,
      sessionType,
      notes,
    } = req.body as {
      teacherId: string;
      subjectId?: string;
      classId?: string;
      academicYearId: string;
      semesterId: string;
      dayOfWeek: DayOfWeek;
      startTime: string;
      endTime: string;
      classroom?: string;
      sessionType?: 'REGULAR' | 'SUBSTITUTION' | 'FREE' | 'CANCELLED';
      notes?: string;
    };

    if (toMinutes(endTime) <= toMinutes(startTime)) {
      throw new AppError('End time must be after start time', 400, 'INVALID_TIME_RANGE');
    }

    const teacher = await User.findOne({ _id: teacherId, departmentId, role: 'TEACHER' });
    if (!teacher) {
      throw new AppError('Teacher not found in your department', 404, 'NOT_FOUND');
    }

    const conflict = await findTimetableConflict({
      teacherId,
      semesterId,
      dayOfWeek,
      startTime,
      endTime,
    });

    if (conflict) {
      throw new AppError(
        `Timetable conflict detected: ${teacher.name} already has a slot on ${dayOfWeek} (${conflict.startTime}–${conflict.endTime})`,
        409,
        'TIMETABLE_CONFLICT'
      );
    }

    const slot = await Timetable.create({
      teacherId,
      subjectId: subjectId || null,
      classId: classId || null,
      academicYearId,
      semesterId,
      departmentId,
      dayOfWeek,
      startTime,
      endTime,
      classroom,
      sessionType: sessionType || 'REGULAR',
      status: 'PUBLISHED',
      notes,
    });

    await Notification.create({
      recipientId: teacher._id,
      title: 'Timetable Updated',
      message: `A ${slot.sessionType.toLowerCase()} session on ${dayOfWeek} (${startTime}–${endTime}) has been published.`,
      notificationType: 'TIMETABLE_UPDATED',
      channel: 'IN_APP',
      relatedEntityType: 'Timetable',
      relatedEntityId: slot._id,
      isRead: false,
    });

    await recordAuditLog({
      userId: req.user!._id,
      action: 'TIMETABLE_SLOT_CREATED',
      entityType: 'Timetable',
      entityId: slot._id,
      departmentId,
      newValue: { teacherId, dayOfWeek, startTime, endTime },
      req,
    });

    const populated = await Timetable.findById(slot._id)
      .populate('teacherId', 'name email')
      .populate('subjectId', 'subjectCode subjectName')
      .populate('classId', 'className section');

    res.status(201).json({ success: true, data: populated });
  }
);

export const updateTimetableSlot = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const departmentId = req.user!.departmentId!;
    const slot = await Timetable.findOne({ _id: req.params.id, departmentId });
    if (!slot) {
      throw new AppError('Timetable slot not found', 404, 'NOT_FOUND');
    }

    const nextDay = (req.body.dayOfWeek || slot.dayOfWeek) as DayOfWeek;
    const nextStart = (req.body.startTime || slot.startTime) as string;
    const nextEnd = (req.body.endTime || slot.endTime) as string;
    const nextSessionType = req.body.sessionType || slot.sessionType;

    if (toMinutes(nextEnd) <= toMinutes(nextStart)) {
      throw new AppError('End time must be after start time', 400, 'INVALID_TIME_RANGE');
    }

    if (nextSessionType !== 'CANCELLED') {
      const conflict = await findTimetableConflict({
        teacherId: slot.teacherId,
        semesterId: slot.semesterId,
        dayOfWeek: nextDay,
        startTime: nextStart,
        endTime: nextEnd,
        excludeId: slot._id.toString(),
      });
      if (conflict) {
        throw new AppError(
          `Timetable conflict detected on ${nextDay} (${conflict.startTime}–${conflict.endTime})`,
          409,
          'TIMETABLE_CONFLICT'
        );
      }
    }

    slot.dayOfWeek = nextDay;
    slot.startTime = nextStart;
    slot.endTime = nextEnd;
    slot.sessionType = nextSessionType;
    if (req.body.classroom !== undefined) slot.classroom = req.body.classroom;
    if (req.body.notes !== undefined) slot.notes = req.body.notes;
    if (req.body.status !== undefined) slot.status = req.body.status;

    await slot.save();

    await Notification.create({
      recipientId: slot.teacherId,
      title: 'Timetable Updated',
      message: `Your ${slot.dayOfWeek} (${slot.startTime}–${slot.endTime}) session was updated (${slot.sessionType}).`,
      notificationType: 'TIMETABLE_UPDATED',
      channel: 'IN_APP',
      relatedEntityType: 'Timetable',
      relatedEntityId: slot._id,
      isRead: false,
    });

    res.json({ success: true, data: slot });
  }
);

export const deleteTimetableSlot = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const deleted = await Timetable.findOneAndDelete({
      _id: req.params.id,
      departmentId: req.user!.departmentId!,
    });
    if (!deleted) {
      throw new AppError('Timetable slot not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, message: 'Timetable slot deleted' });
  }
);
