import { Types } from 'mongoose';
import { CalendarEntry } from '../models/CalendarEntry';
import { ITeacherTimetable, TeacherTimetable } from '../models/TeacherTimetable';
import { DayOfWeek, Timetable } from '../models/Timetable';
import { timesOverlap } from './academicService';

export interface UnifiedCalendarItem {
  id: string;
  title: string;
  description?: string;
  entryType: string;
  sourceType: string;
  sourceId: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  location?: string;
  status: string;
  linkedTaskId?: string | null;
  hasConflict: boolean;
  conflictReason?: string;
}

const JS_DAY_TO_ENUM: Record<number, DayOfWeek | undefined> = {
  1: 'MONDAY',
  2: 'TUESDAY',
  3: 'WEDNESDAY',
  4: 'THURSDAY',
  5: 'FRIDAY',
  6: 'SATURDAY',
};

export async function getUnifiedTeacherCalendar(
  teacherId: Types.ObjectId,
  rangeDays = 30
): Promise<UnifiedCalendarItem[]> {
  const now = new Date();
  const rangeStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7);
  const rangeEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + rangeDays);

  const [entries, timetableSlots, personalTimetable] = await Promise.all([
    CalendarEntry.find({
      teacherId,
      status: { $ne: 'CANCELLED' },
    })
      .sort({ startDate: 1 })
      .lean(),
    Timetable.find({
      teacherId,
      status: 'PUBLISHED',
      sessionType: { $ne: 'CANCELLED' },
    })
      .populate('subjectId', 'subjectCode subjectName')
      .populate('classId', 'className section')
      .lean(),
    TeacherTimetable.findOne({
      teacherId,
      approvalStatus: 'CONFIRMED',
    }).lean<ITeacherTimetable | null>(),
  ]);

  const items: UnifiedCalendarItem[] = entries.map((e) => ({
    id: e._id.toString(),
    title: e.title,
    description: e.description,
    entryType: e.entryType,
    sourceType: e.sourceType,
    sourceId: e.sourceId.toString(),
    startDate: new Date(e.startDate).toISOString(),
    endDate: new Date(e.endDate).toISOString(),
    startTime: e.startTime,
    endTime: e.endTime,
    location: e.location,
    status: e.status,
    linkedTaskId: e.linkedTaskId ? e.linkedTaskId.toString() : null,
    hasConflict: false,
  }));

  // Project weekly timetable slots across the date window
  const cursor = new Date(rangeStart);
  while (cursor <= rangeEnd) {
    const dayEnum = JS_DAY_TO_ENUM[cursor.getDay()];
    if (dayEnum) {
      const daySlots = timetableSlots.filter((s) => s.dayOfWeek === dayEnum);
      for (const slot of daySlots) {
        const sub = slot.subjectId as unknown as {
          subjectCode?: string;
          subjectName?: string;
        } | null;
        const cls = slot.classId as unknown as { className?: string; section?: string } | null;

        const dateISO = new Date(
          cursor.getFullYear(),
          cursor.getMonth(),
          cursor.getDate()
        ).toISOString();

        items.push({
          id: `tt-${slot._id.toString()}-${cursor.toISOString().slice(0, 10)}`,
          title: sub ? `${sub.subjectCode} • ${sub.subjectName}` : 'Free Period',
          description: cls ? `${cls.className} (Sec ${cls.section})` : undefined,
          entryType: 'TEACHING_SCHEDULE',
          sourceType: 'TIMETABLE',
          sourceId: slot._id.toString(),
          startDate: dateISO,
          endDate: dateISO,
          startTime: slot.startTime,
          endTime: slot.endTime,
          location: slot.classroom,
          status: slot.sessionType,
          hasConflict: false,
        });
      }

      if (personalTimetable?.entries?.length) {
        const personalDaySlots = personalTimetable.entries.filter(
          (p) => p.dayOfWeek === dayEnum && p.timetableType !== 'LUNCH'
        );
        for (const pSlot of personalDaySlots) {
          const dateISO = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate()
          ).toISOString();
          items.push({
            id: `ptt-${personalTimetable._id.toString()}-${dayEnum}-${pSlot.startTime}`,
            title: pSlot.subjectCode
              ? `${pSlot.subjectCode} • ${pSlot.subject}`
              : pSlot.subject,
            description: `Personal Timetable (${pSlot.timetableType})`,
            entryType: 'TEACHING_SCHEDULE',
            sourceType: 'PERSONAL_TIMETABLE',
            sourceId: personalTimetable._id.toString(),
            startDate: dateISO,
            endDate: dateISO,
            startTime: pSlot.startTime,
            endTime: pSlot.endTime,
            location: pSlot.classroom ?? undefined,
            status: 'ACTIVE',
            hasConflict: false,
          });
        }
      }
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  // Non-destructive conflict detection across timed items on the same day
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    if (!a.startTime || !a.endTime) continue;
    const aDay = a.startDate.slice(0, 10);

    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      if (!b.startTime || !b.endTime) continue;
      if (aDay !== b.startDate.slice(0, 10)) continue;

      if (timesOverlap(a.startTime, a.endTime, b.startTime, b.endTime)) {
        a.hasConflict = true;
        b.hasConflict = true;
        a.conflictReason = `Overlaps with "${b.title}" (${b.startTime}–${b.endTime})`;
        b.conflictReason = `Overlaps with "${a.title}" (${a.startTime}–${a.endTime})`;
      }
    }
  }

  items.sort((a, b) => {
    const dateDiff = a.startDate.localeCompare(b.startDate);
    if (dateDiff !== 0) return dateDiff;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });

  return items;
}
