import { Types } from 'mongoose';
import { IAcademicEvent } from '../models/AcademicEvent';
import { CalendarEntry, CalendarEntryType } from '../models/CalendarEntry';
import { Notification } from '../models/Notification';
import { DayOfWeek, Timetable } from '../models/Timetable';
import { User } from '../models/User';

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return (h || 0) * 60 + (m || 0);
}

export function timesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return toMinutes(aStart) < toMinutes(bEnd) && toMinutes(bStart) < toMinutes(aEnd);
}

export async function findTimetableConflict(params: {
  teacherId: Types.ObjectId | string;
  semesterId: Types.ObjectId | string;
  dayOfWeek: DayOfWeek;
  startTime: string;
  endTime: string;
  excludeId?: string;
}) {
  const existingSlots = await Timetable.find({
    teacherId: params.teacherId,
    semesterId: params.semesterId,
    dayOfWeek: params.dayOfWeek,
    status: { $ne: 'CANCELLED' },
    sessionType: { $ne: 'CANCELLED' },
    ...(params.excludeId ? { _id: { $ne: params.excludeId } } : {}),
  })
    .populate('subjectId', 'subjectCode subjectName')
    .populate('classId', 'className section');

  return existingSlots.find((slot) =>
    timesOverlap(params.startTime, params.endTime, slot.startTime, slot.endTime)
  );
}

function mapEventCategoryToEntryType(category: string): CalendarEntryType {
  if (
    category === 'FACULTY_MEETING' ||
    category === 'DEPARTMENT_MEETING' ||
    category === 'PARENT_MEETING'
  ) {
    return 'FACULTY_MEETING';
  }
  if (
    category === 'INTERNAL_EXAM' ||
    category === 'UNIVERSITY_EXAM' ||
    category === 'INTERNAL_EXAMINATION' ||
    category === 'UNIVERSITY_EXAMINATION' ||
    category === 'EXAMINATION' ||
    category === 'INTERNAL_ASSESSMENT'
  ) {
    return 'EXAMINATION';
  }
  if (category === 'SUBMISSION_DEADLINE') {
    return 'ACADEMIC_DEADLINE';
  }
  return 'DEPARTMENT_EVENT';
}

export async function syncAcademicEventToTeachers(
  event: IAcademicEvent,
  isUpdate = false
): Promise<{ affectedTeacherCount: number; conflictWarnings: string[] }> {
  if (event.status === 'DRAFT') {
    return { affectedTeacherCount: 0, conflictWarnings: [] };
  }

  const teachers =
    event.targetAudience === 'ALL_FACULTY'
      ? await User.find({
          departmentId: event.departmentId,
          role: 'TEACHER',
          status: 'ACTIVE',
        }).select('_id name')
      : await User.find({
          _id: { $in: event.assignedTeacherIds },
          departmentId: event.departmentId,
          role: 'TEACHER',
          status: 'ACTIVE',
        }).select('_id name');

  const activeTeacherIds = teachers.map((t) => t._id);

  // Cancel obsolete calendar entries for teachers no longer targeted
  if (event.targetAudience === 'SPECIFIC_TEACHERS') {
    await CalendarEntry.updateMany(
      {
        sourceType: 'ACADEMIC_EVENT',
        sourceId: event._id,
        teacherId: { $nin: activeTeacherIds },
      },
      { status: 'CANCELLED', syncStatus: 'OUTDATED' }
    );
  }

  const conflictWarnings: string[] = [];
  const dayNames: DayOfWeek[] = [
    'MONDAY',
    'TUESDAY',
    'WEDNESDAY',
    'THURSDAY',
    'FRIDAY',
    'SATURDAY',
  ];
  const jsDay = new Date(event.startDate).getDay(); // 0=Sun..6=Sat
  const mappedDay = jsDay >= 1 && jsDay <= 6 ? dayNames[jsDay - 1] : null;

  for (const teacher of teachers) {
    await CalendarEntry.findOneAndUpdate(
      {
        teacherId: teacher._id,
        sourceType: 'ACADEMIC_EVENT',
        sourceId: event._id,
      },
      {
        title: event.title,
        description: event.description,
        teacherId: teacher._id,
        departmentId: event.departmentId,
        entryType: mapEventCategoryToEntryType(event.category),
        sourceType: 'ACADEMIC_EVENT',
        sourceId: event._id,
        startDate: event.startDate,
        endDate: event.endDate,
        startTime: event.startTime ?? undefined,
        endTime: event.endTime ?? undefined,
        location: event.venue,
        status: event.status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE',
        syncStatus: 'SYNCED',
      },
      { upsert: true, new: true }
    );

    if (event.status === 'PUBLISHED' && mappedDay && event.startTime && event.endTime) {
      const slots = await Timetable.find({
        teacherId: teacher._id,
        dayOfWeek: mappedDay,
        status: 'PUBLISHED',
        sessionType: { $nin: ['FREE', 'CANCELLED'] },
      });
      const overlapping = slots.find((s) =>
        timesOverlap(event.startTime!, event.endTime!, s.startTime, s.endTime)
      );
      if (overlapping) {
        conflictWarnings.push(
          `${teacher.name} has a class (${overlapping.startTime}–${overlapping.endTime}) on ${mappedDay}`
        );
      }
    }
  }

  if (teachers.length > 0) {
    const formattedDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(new Date(event.startDate));

    const title =
      event.status === 'CANCELLED'
        ? 'Academic Event Cancelled'
        : isUpdate
          ? 'Academic Event Updated'
          : 'New Academic Event Published';

    const message =
      event.status === 'CANCELLED'
        ? `Event: ${event.title} (${formattedDate}) has been cancelled.`
        : `Event: ${event.title} | Date: ${formattedDate}. The event has been synchronized to your personal calendar.`;

    await Notification.insertMany(
      teachers.map((t) => ({
        recipientId: t._id,
        title,
        message,
        notificationType: 'MEETING_SCHEDULED',
        channel: 'IN_APP',
        relatedEntityType: 'AcademicEvent',
        relatedEntityId: event._id,
        isRead: false,
      }))
    );
  }

  return { affectedTeacherCount: teachers.length, conflictWarnings };
}
