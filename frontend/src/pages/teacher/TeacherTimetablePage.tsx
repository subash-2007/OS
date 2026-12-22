import React, { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Clock,
  MapPin,
  Plus,
  Trash2,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDate } from '../../utils/date';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;
const ENTRY_TYPES = ['LECTURE', 'LAB', 'FREE', 'LUNCH', 'OTHER'] as const;

interface TimetableSlot {
  _id: string;
  subjectId?: { subjectCode: string; subjectName: string } | null;
  classId?: { className: string; section: string } | null;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  classroom?: string;
  sessionType: string;
  notes?: string;
}

interface PersonalEntry {
  dayOfWeek: (typeof DAYS)[number];
  startTime: string;
  endTime: string;
  subject: string;
  subjectCode?: string | null;
  classroom?: string | null;
  timetableType: (typeof ENTRY_TYPES)[number];
}

interface PersonalTimetableDoc {
  _id: string;
  originalFileName: string;
  version: number;
  approvalStatus: string;
  extractionConfidence: number;
  entries: PersonalEntry[];
  createdAt: string;
}

interface PersonalTimetableDashboard {
  confirmed: PersonalTimetableDoc | null;
  pendingDraft: PersonalTimetableDoc | null;
  history: PersonalTimetableDoc[];
  daily: {
    dateStr: string;
    dayOfWeek: string;
    currentTimeIST: string;
    todayClasses: PersonalEntry[];
    currentClass: PersonalEntry | null;
    nextClass: PersonalEntry | null;
    remainingClasses: PersonalEntry[];
    freePeriods: PersonalEntry[];
    tomorrowClasses: PersonalEntry[];
  };
}

interface NotificationPref {
  dailyTimetableEnabled: boolean;
  dailyTimetableTime: string;
  workingDaysOnly: boolean;
  sendOnHolidays: boolean;
  whatsappEnabled: boolean;
}

export const TeacherTimetablePage: React.FC = () => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [view, setView] = useState<'DAILY' | 'WEEKLY' | 'HISTORY'>('DAILY');
  const [uploading, setUploading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draftEntries, setDraftEntries] = useState<PersonalEntry[]>([]);

  const { data: deptSlots } = useQuery({
    queryKey: ['teacher-timetable'],
    queryFn: async () =>
      (await apiClient.get<{ success: boolean; data: TimetableSlot[] }>('/teacher/timetable'))
        .data.data,
  });

  const { data: personal, isLoading } = useQuery({
    queryKey: ['teacher-personal-timetable'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: PersonalTimetableDashboard }>(
          '/teacher/personal-timetable'
        )
      ).data.data,
  });

  const { data: pref } = useQuery({
    queryKey: ['teacher-notification-preferences'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: NotificationPref }>(
          '/teacher/notification-preferences'
        )
      ).data.data,
  });

  const [waEnabled, setWaEnabled] = useState(true);
  const [waTime, setWaTime] = useState('07:00');
  const [workingDaysOnly, setWorkingDaysOnly] = useState(true);

  useEffect(() => {
    if (personal?.pendingDraft) {
      setDraftEntries(personal.pendingDraft.entries);
    }
  }, [personal?.pendingDraft]);

  useEffect(() => {
    if (pref) {
      setWaEnabled(pref.dailyTimetableEnabled);
      setWaTime(pref.dailyTimetableTime || '07:00');
      setWorkingDaysOnly(pref.workingDaysOnly);
    }
  }, [pref]);

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiClient.post('/teacher/personal-timetable/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setNotice('Timetable extracted! Review the entries below and click Confirm Timetable.');
      await queryClient.invalidateQueries({ queryKey: ['teacher-personal-timetable'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Timetable extraction failed.'
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmDraft = async () => {
    if (!personal?.pendingDraft) return;
    setConfirming(true);
    setError(null);
    try {
      await apiClient.patch(`/teacher/personal-timetable/${personal.pendingDraft._id}/confirm`, {
        entries: draftEntries,
      });
      setNotice('Personal timetable confirmed and synchronized with My Calendar.');
      await queryClient.invalidateQueries({ queryKey: ['teacher-personal-timetable'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to confirm timetable.'
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleDeleteTimetable = async (id: string) => {
    await apiClient.delete(`/teacher/personal-timetable/${id}`);
    await queryClient.invalidateQueries({ queryKey: ['teacher-personal-timetable'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
  };

  const handleSaveWhatsAppPref = async () => {
    await apiClient.patch('/teacher/notification-preferences', {
      dailyTimetableEnabled: waEnabled,
      dailyTimetableTime: waTime,
      workingDaysOnly,
    });
    setNotice('Daily WhatsApp timetable summary preferences saved.');
    await queryClient.invalidateQueries({ queryKey: ['teacher-notification-preferences'] });
  };

  const activeWeeklyEntries: PersonalEntry[] =
    personal?.confirmed?.entries ??
    (deptSlots ?? []).map((s) => ({
      dayOfWeek: s.dayOfWeek as PersonalEntry['dayOfWeek'],
      startTime: s.startTime,
      endTime: s.endTime,
      subject: s.subjectId ? `${s.subjectId.subjectCode} • ${s.subjectId.subjectName}` : 'Free Period',
      classroom: s.classroom ?? null,
      timetableType: s.sessionType === 'FREE' ? 'FREE' : 'LECTURE',
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Personal Timetable</h1>
          <p className="text-sm text-slate-500">
            Upload your timetable PDF or image for AI extraction, review, and daily WhatsApp updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg"
            onChange={(e) => void handleUpload(e.target.files?.[0] ?? null)}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {uploading ? 'Extracting with Gemini...' : 'Upload My Timetable'}
          </button>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {(['DAILY', 'WEEKLY', 'HISTORY'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  view === v ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {v.charAt(0) + v.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {error}
        </div>
      )}

      {/* Pending AI Extraction Review Grid */}
      {personal?.pendingDraft && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Review Extracted Timetable — {personal.pendingDraft.originalFileName} (Confidence:{' '}
                {Math.round(personal.pendingDraft.extractionConfidence * 100)}%)
              </h2>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraftEntries((prev) => [
                    ...prev,
                    {
                      dayOfWeek: 'MONDAY',
                      startTime: '09:00',
                      endTime: '10:00',
                      subject: 'New Subject',
                      classroom: '',
                      timetableType: 'LECTURE',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <Plus className="h-3.5 w-3.5" /> Add Row
              </button>
              <button
                type="button"
                disabled={confirming}
                onClick={() => void handleConfirmDraft()}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {confirming ? 'Saving...' : 'Confirm Timetable'}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2">Day</th>
                  <th className="px-3 py-2">Start</th>
                  <th className="px-3 py-2">End</th>
                  <th className="px-3 py-2">Subject</th>
                  <th className="px-3 py-2">Room</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftEntries.map((row, idx) => (
                  <tr key={idx}>
                    <td className="px-2 py-1.5">
                      <select
                        value={row.dayOfWeek}
                        onChange={(e) => {
                          const next = [...draftEntries];
                          next[idx] = { ...row, dayOfWeek: e.target.value as PersonalEntry['dayOfWeek'] };
                          setDraftEntries(next);
                        }}
                        className="rounded border border-slate-200 px-2 py-1"
                      >
                        {DAYS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.startTime}
                        onChange={(e) => {
                          const next = [...draftEntries];
                          next[idx] = { ...row, startTime: e.target.value };
                          setDraftEntries(next);
                        }}
                        className="w-16 rounded border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.endTime}
                        onChange={(e) => {
                          const next = [...draftEntries];
                          next[idx] = { ...row, endTime: e.target.value };
                          setDraftEntries(next);
                        }}
                        className="w-16 rounded border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.subject}
                        onChange={(e) => {
                          const next = [...draftEntries];
                          next[idx] = { ...row, subject: e.target.value };
                          setDraftEntries(next);
                        }}
                        className="w-full min-w-[140px] rounded border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        value={row.classroom || ''}
                        onChange={(e) => {
                          const next = [...draftEntries];
                          next[idx] = { ...row, classroom: e.target.value };
                          setDraftEntries(next);
                        }}
                        className="w-24 rounded border border-slate-200 px-2 py-1"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={row.timetableType}
                        onChange={(e) => {
                          const next = [...draftEntries];
                          next[idx] = { ...row, timetableType: e.target.value as PersonalEntry['timetableType'] };
                          setDraftEntries(next);
                        }}
                        className="rounded border border-slate-200 px-2 py-1"
                      >
                        {ENTRY_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftEntries((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 hover:text-rose-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
      ) : view === 'DAILY' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
                <p className="text-xs font-semibold uppercase text-blue-700">Current Class</p>
                {personal?.daily.currentClass ? (
                  <div className="mt-1">
                    <p className="text-base font-bold text-slate-900">
                      {personal.daily.currentClass.subject}
                    </p>
                    <p className="text-xs text-slate-600">
                      {personal.daily.currentClass.startTime}–{personal.daily.currentClass.endTime}{' '}
                      {personal.daily.currentClass.classroom
                        ? `• ${personal.daily.currentClass.classroom}`
                        : ''}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-600">No active class right now.</p>
                )}
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <p className="text-xs font-semibold uppercase text-emerald-700">Next Class</p>
                {personal?.daily.nextClass ? (
                  <div className="mt-1">
                    <p className="text-base font-bold text-slate-900">
                      {personal.daily.nextClass.subject}
                    </p>
                    <p className="text-xs text-slate-600">
                      {personal.daily.nextClass.startTime}–{personal.daily.nextClass.endTime}{' '}
                      {personal.daily.nextClass.classroom
                        ? `• ${personal.daily.nextClass.classroom}`
                        : ''}
                    </p>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-600">No upcoming classes today.</p>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Today&apos;s Schedule ({personal?.daily.dayOfWeek})
              </h2>
              {personal?.daily.todayClasses.length ? (
                <div className="space-y-2">
                  {personal.daily.todayClasses.map((c, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                          <Clock className="h-3.5 w-3.5 text-blue-600" />
                          {c.startTime}–{c.endTime}
                        </span>
                        <span className="font-medium text-slate-800">{c.subject}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {c.classroom && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <MapPin className="h-3 w-3" /> {c.classroom}
                          </span>
                        )}
                        <StatusBadge value={c.timetableType} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No personal timetable confirmed for today. Upload your timetable above to get
                  started.
                </p>
              )}
            </div>
          </div>

          {/* WhatsApp Daily Timetable Summary Preferences */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 h-fit">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-blue-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                WhatsApp Daily Timetable
              </h2>
            </div>
            <label className="flex items-center justify-between text-xs text-slate-700">
              <span>Enable daily morning summary</span>
              <input
                type="checkbox"
                checked={waEnabled}
                onChange={(e) => setWaEnabled(e.target.checked)}
              />
            </label>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Delivery Time (IST)
              </label>
              <input
                type="time"
                value={waTime}
                onChange={(e) => setWaTime(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <label className="flex items-center justify-between text-xs text-slate-700">
              <span>Working days only (Mon–Sat)</span>
              <input
                type="checkbox"
                checked={workingDaysOnly}
                onChange={(e) => setWorkingDaysOnly(e.target.checked)}
              />
            </label>
            <button
              type="button"
              onClick={() => void handleSaveWhatsAppPref()}
              className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Save WhatsApp Schedule
            </button>
          </div>
        </div>
      ) : view === 'WEEKLY' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {DAYS.map((day) => {
            const dayList = activeWeeklyEntries
              .filter((e) => e.dayOfWeek === day)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));
            return (
              <div key={day} className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 border-b border-slate-100 pb-2">
                  {day}
                </h3>
                {dayList.length === 0 ? (
                  <p className="text-xs text-slate-400">No slots scheduled</p>
                ) : (
                  dayList.map((slot, i) => (
                    <div
                      key={i}
                      className="rounded-lg bg-slate-50 px-3 py-2 text-xs space-y-0.5"
                    >
                      <div className="flex justify-between font-semibold text-slate-800">
                        <span>
                          {slot.startTime}–{slot.endTime}
                        </span>
                        <span className="text-[10px] text-blue-700">{slot.timetableType}</span>
                      </div>
                      <p className="text-slate-700">{slot.subject}</p>
                      {slot.classroom && <p className="text-slate-500">{slot.classroom}</p>}
                    </div>
                  ))
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Version</th>
                <th className="px-4 py-3">Slots</th>
                <th className="px-4 py-3">Confidence</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Uploaded</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {personal?.history.map((h) => (
                <tr key={h._id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{h.originalFileName}</td>
                  <td className="px-4 py-3">v{h.version}</td>
                  <td className="px-4 py-3">{h.entries.length}</td>
                  <td className="px-4 py-3">{Math.round(h.extractionConfidence * 100)}%</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={h.approvalStatus} />
                  </td>
                  <td className="px-4 py-3 text-slate-500">{formatISTDate(h.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleDeleteTimetable(h._id)}
                      className="text-rose-600 hover:text-rose-800"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
