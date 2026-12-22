import { Types } from 'mongoose';
import { runTimetableExtractionAgent } from '../agents/timetableAgent';
import { AcademicEvent } from '../models/AcademicEvent';
import { NotificationLog } from '../models/NotificationLog';
import { NotificationPreference } from '../models/NotificationPreference';
import { TaskAssignment } from '../models/TaskAssignment';
import {
  ITeacherTimetable,
  ITeacherTimetableEntry,
  TeacherTimetable,
  TimetableDayOfWeek,
} from '../models/TeacherTimetable';
import { User } from '../models/User';
import { sendWhatsAppReminder } from './whatsappService';
import { AppError } from '../utils/errors';

const JS_DAY_TO_ENUM: Record<number, TimetableDayOfWeek | undefined> = {
  1: 'MONDAY',
  2: 'TUESDAY',
  3: 'WEDNESDAY',
  4: 'THURSDAY',
  5: 'FRIDAY',
  6: 'SATURDAY',
};

function getISTClock(): {
  dateStr: string;
  dayEnum: TimetableDayOfWeek | undefined;
  tomorrowEnum: TimetableDayOfWeek | undefined;
  timeHHmm: string;
  dayDisplay: string;
} {
  const now = new Date();
  const istString = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
  const istDate = new Date(istString);

  const year = istDate.getFullYear();
  const month = String(istDate.getMonth() + 1).padStart(2, '0');
  const day = String(istDate.getDate()).padStart(2, '0');
  const hh = String(istDate.getHours()).padStart(2, '0');
  const mm = String(istDate.getMinutes()).padStart(2, '0');

  const jsDay = istDate.getDay();
  const tomorrowJsDay = (jsDay + 1) % 7;

  const dayDisplay = istDate.toLocaleDateString('en-US', {
    weekday: 'long',
    timeZone: 'Asia/Kolkata',
  });

  return {
    dateStr: `${year}-${month}-${day}`,
    dayEnum: JS_DAY_TO_ENUM[jsDay],
    tomorrowEnum: JS_DAY_TO_ENUM[tomorrowJsDay],
    timeHHmm: `${hh}:${mm}`,
    dayDisplay,
  };
}

export async function uploadAndExtractPersonalTimetable(params: {
  file: Express.Multer.File;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
}) {
  const latest = await TeacherTimetable.findOne({
    teacherId: params.teacherId,
    approvalStatus: { $ne: 'DELETED' },
  }).sort({ version: -1 });

  const nextVersion = (latest?.version ?? 0) + 1;
  const { result } = await runTimetableExtractionAgent({
    filePath: params.file.path,
    originalName: params.file.originalname,
  });

  const draft = await TeacherTimetable.create({
    teacherId: params.teacherId,
    departmentId: params.departmentId,
    originalFileName: params.file.originalname,
    filePath: params.file.path,
    fileType: params.file.mimetype,
    academicYear: result.academicYear ?? null,
    semester: result.semester ?? null,
    entries: result.entries,
    extractionConfidence: result.confidence,
    approvalStatus: 'DRAFT',
    version: nextVersion,
  });

  return draft;
}

export async function confirmPersonalTimetable(params: {
  timetableId: string;
  teacherId: Types.ObjectId;
  entries?: ITeacherTimetableEntry[];
  academicYear?: string | null;
  semester?: string | null;
}) {
  const tt = await TeacherTimetable.findOne({
    _id: params.timetableId,
    teacherId: params.teacherId,
    approvalStatus: { $ne: 'DELETED' },
  });

  if (!tt) {
    throw new AppError('Timetable not found', 404, 'NOT_FOUND');
  }

  if (params.entries) {
    tt.entries = params.entries;
  }
  if (params.academicYear !== undefined) {
    tt.academicYear = params.academicYear;
  }
  if (params.semester !== undefined) {
    tt.semester = params.semester;
  }

  await TeacherTimetable.updateMany(
    {
      teacherId: params.teacherId,
      _id: { $ne: tt._id },
      approvalStatus: 'CONFIRMED',
    },
    { $set: { approvalStatus: 'REPLACED' } }
  );

  tt.approvalStatus = 'CONFIRMED';
  await tt.save();
  return tt;
}

export async function deletePersonalTimetable(timetableId: string, teacherId: Types.ObjectId) {
  const tt = await TeacherTimetable.findOneAndUpdate(
    { _id: timetableId, teacherId, approvalStatus: { $ne: 'DELETED' } },
    { approvalStatus: 'DELETED', deletedAt: new Date() },
    { new: true }
  );
  if (!tt) {
    throw new AppError('Timetable not found', 404, 'NOT_FOUND');
  }
  return tt;
}

export async function getPersonalTimetableDashboard(teacherId: Types.ObjectId) {
  const [confirmed, drafts, history] = await Promise.all([
    TeacherTimetable.findOne({ teacherId, approvalStatus: 'CONFIRMED' })
      .sort({ updatedAt: -1 })
      .lean<ITeacherTimetable | null>(),
    TeacherTimetable.find({ teacherId, approvalStatus: 'DRAFT' })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean<ITeacherTimetable[]>(),
    TeacherTimetable.find({ teacherId, approvalStatus: { $ne: 'DELETED' } })
      .select('_id originalFileName version approvalStatus extractionConfidence createdAt entries')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean<ITeacherTimetable[]>(),
  ]);

  const clock = getISTClock();
  const entries = confirmed?.entries ?? [];
  const sortByTime = (a: ITeacherTimetableEntry, b: ITeacherTimetableEntry) =>
    a.startTime.localeCompare(b.startTime);

  const todayClasses = clock.dayEnum
    ? entries.filter((e) => e.dayOfWeek === clock.dayEnum).sort(sortByTime)
    : [];
  const tomorrowClasses = clock.tomorrowEnum
    ? entries.filter((e) => e.dayOfWeek === clock.tomorrowEnum).sort(sortByTime)
    : [];

  const currentClass =
    todayClasses.find(
      (c) =>
        c.timetableType !== 'FREE' &&
        c.timetableType !== 'LUNCH' &&
        c.startTime <= clock.timeHHmm &&
        c.endTime > clock.timeHHmm
    ) ?? null;

  const remainingClasses = todayClasses.filter((c) => c.startTime > clock.timeHHmm);
  const nextClass =
    remainingClasses.find((c) => c.timetableType !== 'FREE' && c.timetableType !== 'LUNCH') ??
    null;
  const freePeriods = todayClasses.filter((c) => c.timetableType === 'FREE');

  return {
    confirmed,
    pendingDraft: drafts[0] ?? null,
    history,
    daily: {
      dateStr: clock.dateStr,
      dayOfWeek: clock.dayEnum ?? 'SUNDAY',
      currentTimeIST: clock.timeHHmm,
      todayClasses,
      currentClass,
      nextClass,
      remainingClasses,
      freePeriods,
      tomorrowClasses,
    },
  };
}

export async function getOrCreateNotificationPreference(
  teacherId: Types.ObjectId,
  departmentId: Types.ObjectId
) {
  let pref = await NotificationPreference.findOne({ teacherId });
  if (!pref) {
    pref = await NotificationPreference.create({ teacherId, departmentId });
  }
  return pref;
}

export function formatDailyTimetableWhatsAppMessage(params: {
  dayDisplay: string;
  classes: ITeacherTimetableEntry[];
  upcomingDeadlines: Array<{ title: string; deadline?: Date | null }>;
}): string {
  const teachingCount = params.classes.filter(
    (c) => c.timetableType !== 'FREE' && c.timetableType !== 'LUNCH'
  ).length;

  const lines = params.classes.map((c) => {
    const room = c.classroom ? ` — ${c.classroom}` : '';
    return `${c.startTime}–${c.endTime} — ${c.subject}${room}`;
  });

  const deadlineLines = params.upcomingDeadlines
    .slice(0, 3)
    .map((d) => `- ${d.title}`);

  return [
    `FACULTYOS AI — TODAY'S TIMETABLE`,
    ``,
    `Good morning!`,
    ``,
    `Your schedule for ${params.dayDisplay}:`,
    ``,
    ...(lines.length > 0 ? lines : ['No classes scheduled today.']),
    ``,
    `Today's total classes: ${teachingCount}`,
    ...(deadlineLines.length > 0
      ? ['', 'Upcoming academic responsibilities:', ...deadlineLines]
      : []),
    ``,
    `Have a productive day!`,
  ].join('\n');
}

export async function dispatchDueDailyTimetableSummaries(): Promise<number> {
  const clock = getISTClock();
  const prefs = await NotificationPreference.find({
    dailyTimetableEnabled: true,
    whatsappEnabled: true,
    lastDailyTimetableSentDate: { $ne: clock.dateStr },
  });

  let sentCount = 0;

  for (const pref of prefs) {
    if (pref.dailyTimetableTime > clock.timeHHmm) continue;
    if (pref.workingDaysOnly && !clock.dayEnum) continue;

    // Skip configured institutional holidays unless explicitly enabled
    if (!pref.sendOnHolidays) {
      const todayStart = new Date(`${clock.dateStr}T00:00:00+05:30`);
      const todayEnd = new Date(`${clock.dateStr}T23:59:59+05:30`);
      const holiday = await AcademicEvent.findOne({
        departmentId: pref.departmentId,
        eventType: 'HOLIDAY',
        status: 'ACTIVE',
        startDate: { $lte: todayEnd },
        endDate: { $gte: todayStart },
      });
      if (holiday) continue;
    }

    const confirmed = await TeacherTimetable.findOne({
      teacherId: pref.teacherId,
      approvalStatus: 'CONFIRMED',
    }).lean<ITeacherTimetable | null>();
    if (!confirmed && !pref.emptyScheduleNotify) continue;

    const todayClasses =
      clock.dayEnum && confirmed
        ? confirmed.entries
            .filter((e) => e.dayOfWeek === clock.dayEnum)
            .sort((a, b) => a.startTime.localeCompare(b.startTime))
        : [];

    if (todayClasses.length === 0 && !pref.emptyScheduleNotify) continue;

    const teacher = await User.findById(pref.teacherId);
    if (!teacher || teacher.status !== 'ACTIVE') continue;

    const pendingAssignments = await TaskAssignment.find({
      teacherId: pref.teacherId,
      assignmentStatus: { $in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
    })
      .populate('taskId', 'title deadline')
      .limit(3)
      .lean();

    const upcomingDeadlines = pendingAssignments
      .map((a) => a.taskId as unknown as { title?: string; deadline?: Date | null } | null)
      .filter((t): t is { title: string; deadline?: Date | null } => Boolean(t?.title));

    const body = formatDailyTimetableWhatsAppMessage({
      dayDisplay: clock.dayDisplay,
      classes: todayClasses,
      upcomingDeadlines,
    });

    const sendRes = await sendWhatsAppReminder({
      whatsappNumber: teacher.whatsappNumber,
      whatsappConsent: teacher.whatsappConsent,
      messageBody: body,
    });

    await NotificationLog.create({
      teacherId: teacher._id,
      departmentId: pref.departmentId,
      channel: 'WHATSAPP',
      providerMessageId: sendRes.providerMessageId ?? null,
      status: sendRes.ok ? 'SENT' : 'FAILED',
      errorMessage: sendRes.errorMessage ?? null,
    });

    if (sendRes.ok) {
      pref.lastDailyTimetableSentDate = clock.dateStr;
      await pref.save();
      sentCount++;
    }
  }

  return sentCount;
}
