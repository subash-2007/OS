import { google } from 'googleapis';
import { Types } from 'mongoose';
import { CalendarEntry } from '../models/CalendarEntry';
import { getUnifiedTeacherCalendar } from '../services/calendarService';
import { getAuthorizedGoogleClientForTeacher } from '../services/googleOAuthService';

export interface SuggestedTimeSlot {
  date: string;
  startTime: string;
  endTime: string;
}

/**
 * Finds up to 3 conflict-free 60-minute slots on the target date (09:00-17:00 IST).
 */
export async function suggestAlternativeSlots(
  teacherId: Types.ObjectId,
  targetDate: Date
): Promise<SuggestedTimeSlot[]> {
  const items = await getUnifiedTeacherCalendar(teacherId, 30);
  const dateStr = targetDate.toISOString().slice(0, 10);
  const dayEvents = items.filter(
    (item) => item.startDate.slice(0, 10) === dateStr && item.startTime && item.endTime
  );

  const candidateHours = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00'];
  const suggestions: SuggestedTimeSlot[] = [];

  for (const startTime of candidateHours) {
    const endHour = String(parseInt(startTime.slice(0, 2), 10) + 1).padStart(2, '0');
    const endTime = `${endHour}:00`;

    const overlaps = dayEvents.some(
      (ev) => !(endTime <= (ev.startTime || '') || startTime >= (ev.endTime || ''))
    );

    if (!overlaps) {
      suggestions.push({ date: dateStr, startTime, endTime });
      if (suggestions.length >= 3) break;
    }
  }

  return suggestions;
}

/**
 * Idempotently pushes or updates an approved CalendarEntry in Google Calendar.
 * Date-only deadlines are created as all-day events (never assigned invented times).
 */
export async function syncCalendarEntryToGoogle(
  entryId: Types.ObjectId,
  teacherId: Types.ObjectId
): Promise<{ synced: boolean; externalEventId?: string | null; reason?: string }> {
  const entry = await CalendarEntry.findOne({ _id: entryId, teacherId });
  if (!entry) {
    return { synced: false, reason: 'CalendarEntry not found' };
  }

  const authCtx = await getAuthorizedGoogleClientForTeacher(teacherId);
  if (!authCtx) {
    entry.syncStatus = 'PENDING';
    await entry.save();
    return { synced: false, reason: 'Google account not connected' };
  }

  const calendar = google.calendar({ version: 'v3', auth: authCtx.client });
  const dateOnly = entry.startDate.toISOString().slice(0, 10);
  const isAllDay = entry.isAllDay || !entry.startTime;

  const requestBody = isAllDay
    ? {
        summary: entry.title,
        description: entry.description || '',
        location: entry.location || undefined,
        start: { date: dateOnly },
        end: { date: dateOnly },
      }
    : {
        summary: entry.title,
        description: entry.description || '',
        location: entry.location || undefined,
        start: {
          dateTime: `${dateOnly}T${entry.startTime}:00+05:30`,
          timeZone: 'Asia/Kolkata',
        },
        end: {
          dateTime: `${dateOnly}T${entry.endTime || entry.startTime}:00+05:30`,
          timeZone: 'Asia/Kolkata',
        },
      };

  try {
    if (entry.status === 'CANCELLED' && entry.externalEventId) {
      await calendar.events.delete({
        calendarId: 'primary',
        eventId: entry.externalEventId,
      });
      entry.syncStatus = 'SYNCED';
      await entry.save();
      return { synced: true, externalEventId: entry.externalEventId };
    }

    if (entry.externalEventId) {
      const updated = await calendar.events.patch({
        calendarId: 'primary',
        eventId: entry.externalEventId,
        requestBody,
      });
      entry.syncStatus = 'SYNCED';
      await entry.save();
      return { synced: true, externalEventId: updated.data.id };
    }

    const created = await calendar.events.insert({
      calendarId: 'primary',
      requestBody,
    });
    entry.externalProvider = 'GOOGLE';
    entry.externalEventId = created.data.id ?? null;
    entry.syncStatus = 'SYNCED';
    await entry.save();

    return { synced: true, externalEventId: entry.externalEventId };
  } catch (err) {
    entry.syncStatus = 'PENDING';
    await entry.save();
    return {
      synced: false,
      reason: err instanceof Error ? err.message : 'Google Calendar API error',
    };
  }
}
