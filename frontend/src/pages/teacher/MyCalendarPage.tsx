import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, Clock, MapPin, Plus, RefreshCw, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDate } from '../../utils/date';

interface UnifiedCalendarItem {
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
  hasConflict: boolean;
  conflictReason?: string;
}

const ENTRY_COLORS: Record<string, string> = {
  TEACHING_SCHEDULE: 'border-l-4 border-l-blue-600',
  DEPARTMENT_EVENT: 'border-l-4 border-l-indigo-600',
  FACULTY_MEETING: 'border-l-4 border-l-amber-500',
  ACADEMIC_DEADLINE: 'border-l-4 border-l-rose-600',
  EXAMINATION: 'border-l-4 border-l-purple-600',
};

export const MyCalendarPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [view, setView] = useState<'AGENDA' | 'DAY' | 'WEEK' | 'MONTH'>('AGENDA');
  const [selected, setSelected] = useState<UnifiedCalendarItem | null>(null);
  const [showTimetable, setShowTimetable] = useState(true);
  const [showTasks, setShowTasks] = useState(true);
  const [showMeetings, setShowMeetings] = useState(true);
  const [showEvents, setShowEvents] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newStart, setNewStart] = useState('');
  const [newEnd, setNewEnd] = useState('');
  const [newLocation, setNewLocation] = useState('');

  const { data: items, isLoading } = useQuery({
    queryKey: ['teacher-my-calendar'],
    queryFn: async () =>
      (await apiClient.get<{ success: boolean; data: UnifiedCalendarItem[] }>(
        '/teacher/my-calendar'
      )).data.data,
  });

  const conflicts = useMemo(() => items?.filter((i) => i.hasConflict) ?? [], [items]);

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();
  const daysInMonth = useMemo(() => {
    const total = new Date(currentYear, currentMonth + 1, 0).getDate();
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [currentMonth, currentYear]);

  const filteredItems = useMemo(() => {
    if (!items) return [];
    return items.filter((item) => {
      if (item.entryType === 'TEACHING_SCHEDULE' && !showTimetable) return false;
      if (item.entryType === 'ACADEMIC_DEADLINE' && !showTasks) return false;
      if (item.entryType === 'FACULTY_MEETING' && !showMeetings) return false;
      if (
        !['TEACHING_SCHEDULE', 'ACADEMIC_DEADLINE', 'FACULTY_MEETING'].includes(item.entryType) &&
        !showEvents
      ) {
        return false;
      }

      const d = new Date(item.startDate);
      if (view === 'DAY') {
        return d.toDateString() === now.toDateString();
      }
      if (view === 'WEEK') {
        const diff = (d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
        return diff >= -1 && diff <= 7;
      }
      return true;
    });
  }, [items, view, now, showTimetable, showTasks, showMeetings, showEvents]);

  const handleGoogleSync = async () => {
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await apiClient.post<{
        success: boolean;
        data: { attempted: number; syncedCount: number };
      }>('/teacher/calendar/sync');
      setSyncMessage(
        `Google Calendar sync complete: ${res.data.data.syncedCount} of ${res.data.data.attempted} event(s) synced.`
      );
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
    } finally {
      setSyncing(false);
    }
  };

  const handleCreatePersonalEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiClient.post('/teacher/my-calendar/events', {
      title: newTitle,
      startDate: newDate,
      startTime: newStart || undefined,
      endTime: newEnd || undefined,
      location: newLocation || undefined,
    });
    setAddOpen(false);
    setNewTitle('');
    setNewStart('');
    setNewEnd('');
    setNewLocation('');
    await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">My Calendar</h1>
          <p className="text-sm text-slate-500">
            Unified personal schedule combining timetable, department events, and task deadlines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-3.5 w-3.5" /> Add Event
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleGoogleSync()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> {syncing ? 'Syncing...' : 'Sync Google Calendar'}
          </button>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
          {(['DAY', 'WEEK', 'MONTH', 'AGENDA'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                view === v ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {v.charAt(0) + v.slice(1).toLowerCase()}
            </button>
          ))}
          </div>
        </div>
      </div>

      {syncMessage && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
          {syncMessage}
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            {conflicts.length} Schedule Conflict Warning(s) Detected
          </div>
          <p className="mt-0.5 text-xs">
            Conflicting entries are highlighted below without modifying or deleting your existing
            schedule.
          </p>
        </div>
      )}

      {/* Category Toggles & Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 cursor-pointer">
          <input
            type="checkbox"
            checked={showTimetable}
            onChange={(e) => setShowTimetable(e.target.checked)}
          />
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Timetable
        </label>
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 cursor-pointer">
          <input type="checkbox" checked={showTasks} onChange={(e) => setShowTasks(e.target.checked)} />
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Task Deadlines
        </label>
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 cursor-pointer">
          <input
            type="checkbox"
            checked={showMeetings}
            onChange={(e) => setShowMeetings(e.target.checked)}
          />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Meetings
        </label>
        <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 cursor-pointer">
          <input
            type="checkbox"
            checked={showEvents}
            onChange={(e) => setShowEvents(e.target.checked)}
          />
          <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" /> Academic Events
        </label>
      </div>

      {isLoading ? (
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
      ) : view === 'MONTH' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900 mb-4">
            {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(now)}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {daysInMonth.map((dayNum) => {
              const dayEvents =
                items?.filter((ev) => {
                  const d = new Date(ev.startDate);
                  return (
                    d.getFullYear() === currentYear &&
                    d.getMonth() === currentMonth &&
                    d.getDate() === dayNum
                  );
                }) || [];
              return (
                <div
                  key={dayNum}
                  className={`min-h-24 rounded-lg border p-2 text-xs ${
                    dayNum === now.getDate()
                      ? 'border-blue-500 bg-blue-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="font-semibold text-slate-700">{dayNum}</span>
                  <div className="mt-1 space-y-1">
                    {dayEvents.slice(0, 3).map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelected(ev)}
                        className={`w-full text-left truncate rounded px-1.5 py-0.5 text-[11px] ${
                          ev.hasConflict
                            ? 'bg-amber-100 text-amber-900 font-semibold'
                            : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                        }`}
                      >
                        {ev.startTime ? `${ev.startTime} ` : ''}
                        {ev.title}
                      </button>
                    ))}
                    {dayEvents.length > 3 && (
                      <p className="text-[10px] text-slate-400">+{dayEvents.length - 3} more</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            No calendar items found in this view
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Your unified calendar combines your personal timetable, approved tasks, meetings, and
            connected Google Calendar events.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Link
              to="/teacher/timetable"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Upload Timetable
            </Link>
            <Link
              to="/teacher/tasks"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View Tasks
            </Link>
            <Link
              to="/teacher/email"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Connect Gmail
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelected(item)}
              className={`w-full text-left rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:shadow-md transition-all flex flex-wrap items-center justify-between gap-3 ${
                ENTRY_COLORS[item.entryType] || 'border-l-4 border-l-slate-400'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-slate-500" />
                  <span className="font-semibold text-slate-900">{item.title}</span>
                  <StatusBadge value={item.entryType} />
                  {item.hasConflict && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                      <AlertTriangle className="h-3 w-3" /> Conflict
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatISTDate(item.startDate)}
                    {item.startTime ? ` (${item.startTime}–${item.endTime || ''})` : ''}
                  </span>
                  {item.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {item.location}
                    </span>
                  )}
                </div>
                {item.conflictReason && (
                  <p className="text-xs text-amber-700">{item.conflictReason}</p>
                )}
              </div>
              <StatusBadge value={item.status} />
            </button>
          ))}
        </div>
      )}

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleCreatePersonalEvent}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Add Personal Event</h2>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>
            <input
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Event title"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                required
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="time"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="time"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <input
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              placeholder="Venue / Location (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Save Event
            </button>
          </form>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <StatusBadge value={selected.entryType} />
                <h2 className="mt-2 text-lg font-bold text-slate-900">{selected.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {selected.description && (
              <p className="text-sm text-slate-600">{selected.description}</p>
            )}
            {selected.conflictReason && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                {selected.conflictReason}
              </div>
            )}
            <dl className="space-y-2 text-sm border-t border-slate-100 pt-3">
              <div className="flex justify-between">
                <dt className="text-slate-500">Date</dt>
                <dd className="font-medium text-slate-900">{formatISTDate(selected.startDate)}</dd>
              </div>
              {selected.startTime && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Time</dt>
                  <dd className="font-medium text-slate-900">
                    {selected.startTime} – {selected.endTime}
                  </dd>
                </div>
              )}
              {selected.location && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Location</dt>
                  <dd className="font-medium text-slate-900">{selected.location}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-500">Source</dt>
                <dd className="font-medium text-slate-900">{selected.sourceType}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <StatusBadge value={selected.status} />
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
