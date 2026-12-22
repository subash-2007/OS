import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Calendar as CalendarIcon,
  MapPin,
  Clock,
  X,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Info,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDate, formatISTDateTime } from '../../utils/date';

type CalendarView = 'AGENDA' | 'MONTH' | 'WEEK' | 'DAY' | 'YEAR';

interface AcademicEventItem {
  _id: string;
  title: string;
  originalTitle?: string;
  description?: string;
  category: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  isTentative?: boolean;
  venue?: string;
  academicYear?: string;
  semester?: string;
  verificationStatus?: string;
  sourceDocument?: string;
  sourceDocumentId?: { _id: string; originalName: string } | null;
  createdBy?: { name: string; email: string };
  updatedAt?: string;
}

const CATEGORY_PILL_COLORS: Record<string, string> = {
  ACADEMIC_ACTIVITY: 'bg-blue-600 text-white',
  ACADEMIC_EVENT: 'bg-blue-600 text-white',
  SEMESTER_ACTIVITY: 'bg-blue-700 text-white',
  INTERNAL_EXAMINATION: 'bg-rose-600 text-white',
  INTERNAL_EXAM: 'bg-rose-600 text-white',
  UNIVERSITY_EXAMINATION: 'bg-rose-700 text-white',
  UNIVERSITY_EXAM: 'bg-rose-700 text-white',
  EXAMINATION: 'bg-rose-600 text-white',
  INTERNAL_ASSESSMENT: 'bg-rose-600 text-white',
  HOLIDAY: 'bg-emerald-600 text-white',
  FACULTY_MEETING: 'bg-purple-600 text-white',
  DEPARTMENT_MEETING: 'bg-purple-600 text-white',
  PARENT_MEETING: 'bg-purple-600 text-white',
  WORKSHOP: 'bg-orange-500 text-white',
  FDP: 'bg-orange-500 text-white',
  PROJECT_REVIEW: 'bg-orange-500 text-white',
  INDUSTRIAL_VISIT: 'bg-orange-500 text-white',
  DEPARTMENT_EVENT: 'bg-orange-500 text-white',
  SUBMISSION_DEADLINE: 'bg-amber-500 text-white',
};

const ACADEMIC_MONTHS = [
  { year: 2026, month: 11, label: 'December 2026' },
  { year: 2027, month: 0, label: 'January 2027' },
  { year: 2027, month: 1, label: 'February 2027' },
  { year: 2027, month: 2, label: 'March 2027' },
  { year: 2027, month: 3, label: 'April 2027' },
  { year: 2027, month: 4, label: 'May 2027' },
  { year: 2027, month: 5, label: 'June 2027' },
  { year: 2027, month: 6, label: 'July 2027' },
];

export const TeacherAcademicCalendarPage: React.FC = () => {
  const [view, setView] = useState<CalendarView>('MONTH');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('');
  const [cursorDate, setCursorDate] = useState(() => new Date());
  const [selectedEvent, setSelectedEvent] = useState<AcademicEventItem | null>(null);

  const { data: events, isLoading } = useQuery({
    queryKey: ['teacher-academic-calendar', categoryFilter, semesterFilter],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: AcademicEventItem[] }>(
          '/teacher/academic-calendar',
          {
            params: {
              category: categoryFilter || undefined,
              semester: semesterFilter || undefined,
            },
          }
        )
      ).data.data,
  });

  const now = new Date();
  const displayYear = cursorDate.getFullYear();
  const displayMonth = cursorDate.getMonth();

  const filteredEvents = useMemo(() => {
    if (!events) return [];
    return events.filter((ev) => {
      const s = new Date(ev.startDate);
      const e = new Date(ev.endDate || ev.startDate);
      if (view === 'MONTH') {
        const monthStart = new Date(displayYear, displayMonth, 1);
        const monthEnd = new Date(displayYear, displayMonth + 1, 0, 23, 59, 59);
        return e >= monthStart && s <= monthEnd;
      }
      if (view === 'DAY') {
        return s.toDateString() === cursorDate.toDateString();
      }
      if (view === 'WEEK') {
        const diff = (s.getTime() - cursorDate.getTime()) / (1000 * 60 * 60 * 24);
        return diff >= -1 && diff <= 7;
      }
      return true;
    });
  }, [events, view, displayYear, displayMonth, cursorDate]);

  const daysInMonth = useMemo(() => {
    const total = new Date(displayYear, displayMonth + 1, 0).getDate();
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [displayYear, displayMonth]);

  const stepMonth = (delta: number) => {
    setCursorDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  };

  const openSourcePdf = async (docId: string) => {
    const res = await apiClient.get(`/teacher/academic-calendar/documents/${docId}/file`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Overall Academic Calendar</h1>
          <p className="text-sm text-slate-500">
            Official Academic Calendar (2026–2027 Even Semester) • Sri Eshwar College of
            Engineering.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={`${displayYear}-${displayMonth}`}
            onChange={(e) => {
              const [y, m] = e.target.value.split('-').map(Number);
              setCursorDate(new Date(y, m, 1));
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            {ACADEMIC_MONTHS.map((m) => (
              <option key={m.label} value={`${m.year}-${m.month}`}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            value={semesterFilter}
            onChange={(e) => setSemesterFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Semesters</option>
            <option value="ODD">Odd Semester</option>
            <option value="EVEN">Even Semester</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            <option value="HOLIDAY">Holiday</option>
            <option value="ACADEMIC_ACTIVITY">Academic Activity</option>
            <option value="INTERNAL_ASSESSMENT">CIA &amp; SAT Assessment</option>
            <option value="EXAMINATION">Examination</option>
            <option value="FACULTY_MEETING">CCM / Faculty Meeting</option>
            <option value="PARENT_MEETING">Parents Meeting</option>
            <option value="PROJECT_REVIEW">Project Review</option>
            <option value="INDUSTRIAL_VISIT">Industrial Visit</option>
            <option value="SEMESTER_ACTIVITY">Semester Activity</option>
            <option value="DEPARTMENT_EVENT">Department Event</option>
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            {(['DAY', 'WEEK', 'MONTH', 'YEAR', 'AGENDA'] as CalendarView[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  view === v ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {v.charAt(0) + v.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap gap-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Holiday
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Examination / CIA &amp; SAT
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Academic / Semester Activity
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-purple-600" /> CCM / Parents Meeting
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> Project Review / IV / Event
        </span>
      </div>

      {isLoading ? (
        <div className="h-64 rounded-xl bg-slate-200 animate-pulse" />
      ) : view === 'AGENDA' || view === 'DAY' || view === 'WEEK' ? (
        <div className="space-y-3">
          {!filteredEvents.length ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No academic events available.
            </div>
          ) : (
            filteredEvents.map((ev) => (
              <button
                key={ev._id}
                type="button"
                onClick={() => setSelectedEvent(ev)}
                className="w-full text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-blue-300 transition-all flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-blue-700" />
                    <h2 className="font-semibold text-slate-900">{ev.title}</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                        CATEGORY_PILL_COLORS[ev.category] || 'bg-slate-600 text-white'
                      }`}
                    >
                      {ev.category.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {ev.description && (
                    <p className="text-sm text-slate-600 line-clamp-1">{ev.description}</p>
                  )}
                  <div className="flex flex-wrap gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {formatISTDate(ev.startDate)}
                      {ev.endDate && ev.endDate.slice(0, 10) !== ev.startDate.slice(0, 10)
                        ? ` – ${formatISTDate(ev.endDate)}`
                        : ''}
                    </span>
                    {ev.venue && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" /> {ev.venue}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      ) : view === 'MONTH' ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(
                new Date(displayYear, displayMonth, 1)
              )}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {daysInMonth.map((dayNum) => {
              const cellDate = new Date(displayYear, displayMonth, dayNum);
              const dayName = new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(
                cellDate
              );
              const dayEvents =
                events?.filter((ev) => {
                  const s = new Date(ev.startDate);
                  const e = new Date(ev.endDate || ev.startDate);
                  const sDay = new Date(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate());
                  const eDay = new Date(e.getUTCFullYear(), e.getUTCMonth(), e.getUTCDate());
                  return cellDate >= sDay && cellDate <= eDay;
                }) || [];
              return (
                <div
                  key={dayNum}
                  className={`min-h-24 rounded-lg border p-2 text-xs ${
                    dayNum === now.getDate() &&
                    displayMonth === now.getMonth() &&
                    displayYear === now.getFullYear()
                      ? 'border-blue-500 bg-blue-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-slate-700">
                    <span className="font-semibold">{dayNum}</span>
                    <span className="text-[10px] text-slate-400">{dayName}</span>
                  </div>
                  <div className="mt-1 space-y-1">
                    {dayEvents.map((ev) => (
                      <button
                        key={ev._id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className={`w-full text-left truncate rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          CATEGORY_PILL_COLORS[ev.category] || 'bg-blue-600 text-white'
                        }`}
                        title={ev.title}
                      >
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {ACADEMIC_MONTHS.map((m) => {
            const monthEvents =
              events?.filter((ev) => {
                const d = new Date(ev.startDate);
                return d.getUTCFullYear() === m.year && d.getUTCMonth() === m.month;
              }) || [];
            return (
              <div
                key={m.label}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <h3 className="font-semibold text-slate-900 mb-2">{m.label}</h3>
                {monthEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">No events</p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {monthEvents.map((ev) => (
                      <li key={ev._id}>
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(ev)}
                          className="text-left text-blue-700 hover:underline"
                        >
                          {formatISTDate(ev.startDate)} — {ev.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Official Calendar Footnotes */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 space-y-1">
        <div className="flex items-center gap-1.5 font-semibold text-slate-800">
          <Info className="h-3.5 w-3.5 text-blue-700" /> Official Calendar Notes (2026–2027 Even
          Semester)
        </div>
        <p>
          <strong>* Tentative Dates:</strong> Circular will be released by the respective
          in-charges.
        </p>
        <p>
          <strong>Abbreviations:</strong> CCM — Class Committee Meeting • CIA — Continuous Internal
          Assessment • SAT — Skill Assessment Test.
        </p>
        <p>
          <strong>Saturday Rule:</strong> 1st and 3rd Saturday will be a holiday for the
          institution, unless compensated.
        </p>
      </div>

      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <StatusBadge value={selectedEvent.category} />
                <h2 className="mt-2 text-lg font-bold text-slate-900">
                  {selectedEvent.originalTitle || selectedEvent.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {selectedEvent.description && (
              <p className="text-sm text-slate-600">{selectedEvent.description}</p>
            )}
            <dl className="space-y-2 text-xs border-t border-slate-100 pt-3">
              <div className="flex justify-between">
                <dt className="text-slate-500">Dates</dt>
                <dd className="font-medium text-slate-900">
                  {formatISTDate(selectedEvent.startDate)} – {formatISTDate(selectedEvent.endDate)}
                </dd>
              </div>
              {selectedEvent.venue && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Venue</dt>
                  <dd className="font-medium text-slate-900">{selectedEvent.venue}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-500">Academic Year / Semester</dt>
                <dd className="font-medium text-slate-900">
                  {selectedEvent.academicYear || '—'}{' '}
                  {selectedEvent.semester ? `(${selectedEvent.semester})` : ''}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Verification Status</dt>
                <dd className="font-medium text-emerald-700">
                  {selectedEvent.verificationStatus || 'APPROVED'}
                </dd>
              </div>
              {selectedEvent.updatedAt && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">Last Updated</dt>
                  <dd className="text-slate-700">{formatISTDateTime(selectedEvent.updatedAt)}</dd>
                </div>
              )}
              {(selectedEvent.sourceDocumentId || selectedEvent.sourceDocument) && (
                <div className="flex justify-between items-center pt-1">
                  <dt className="text-slate-500">Source Document</dt>
                  <dd>
                    {selectedEvent.sourceDocumentId ? (
                      <button
                        type="button"
                        onClick={() => void openSourcePdf(selectedEvent.sourceDocumentId!._id)}
                        className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                      >
                        {selectedEvent.sourceDocumentId.originalName}
                        <ExternalLink className="h-3 w-3" />
                      </button>
                    ) : (
                      <span className="font-medium text-slate-700">
                        {selectedEvent.sourceDocument}
                      </span>
                    )}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
};
