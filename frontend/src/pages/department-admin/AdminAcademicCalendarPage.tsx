import React, { useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  MapPin,
  Clock,
  AlertTriangle,
  Upload,
  FileText,
  CheckCircle2,
  Trash2,
  ExternalLink,
  Edit2,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDate, formatISTDateTime } from '../../utils/date';

interface AcademicEventItem {
  _id: string;
  title: string;
  description?: string;
  category: string;
  startDate: string;
  endDate: string;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay?: boolean;
  venue?: string;
  academicYear?: string;
  semester?: string;
  targetAudience: 'ALL_FACULTY' | 'SPECIFIC_TEACHERS';
  sourceType: 'MANUAL' | 'OFFICIAL_ACADEMIC_CALENDAR';
  sourceDocumentId?: { _id: string; originalName: string } | null;
  verificationStatus: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  needsDateVerification?: boolean;
  status: 'PUBLISHED' | 'DRAFT' | 'CANCELLED';
  updatedAt: string;
}

interface SourceDocItem {
  _id: string;
  originalName: string;
  processingStatus: string;
  aiSummary?: string;
  createdAt: string;
}

const CATEGORY_COLORS: Record<string, string> = {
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

const ALL_CATEGORIES = [
  'HOLIDAY',
  'ACADEMIC_ACTIVITY',
  'EXAMINATION',
  'INTERNAL_ASSESSMENT',
  'FACULTY_MEETING',
  'PARENT_MEETING',
  'INDUSTRIAL_VISIT',
  'PROJECT_REVIEW',
  'SEMESTER_ACTIVITY',
  'DEPARTMENT_EVENT',
  'WORKSHOP',
  'SUBMISSION_DEADLINE',
  'OTHER',
];

export const AdminAcademicCalendarPage: React.FC = () => {
  const queryClient = useQueryClient();
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AcademicEventItem | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<AcademicEventItem | null>(null);
  const [selectedDraftIds, setSelectedDraftIds] = useState<string[]>([]);

  const [academicYearInput, setAcademicYearInput] = useState('2026-2027');
  const [semesterInput, setSemesterInput] = useState('');
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [importBanner, setImportBanner] = useState<string | null>(null);
  const [conflictWarnings, setConflictWarnings] = useState<string[]>([]);

  const [categoryFilter, setCategoryFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'ACADEMIC_ACTIVITY',
    startDate: '',
    endDate: '',
    startTime: '',
    endTime: '',
    academicYear: '2026-2027',
    semester: '',
    venue: '',
  });
  const [saving, setSaving] = useState(false);

  const { data: events, isLoading } = useQuery({
    queryKey: ['admin-academic-events'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: AcademicEventItem[] }>(
          '/department-admin/academic-events'
        )
      ).data.data,
  });

  const { data: sourceDocs } = useQuery({
    queryKey: ['admin-calendar-docs'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: SourceDocItem[] }>(
          '/department-admin/academic-calendar/documents'
        )
      ).data.data,
  });

  const draftEvents = useMemo(
    () => events?.filter((e) => e.status === 'DRAFT' && e.verificationStatus === 'PENDING_REVIEW') ?? [],
    [events]
  );

  const publishedEvents = useMemo(() => {
    return (events ?? []).filter((e) => {
      if (e.status !== 'PUBLISHED') return false;
      if (categoryFilter && e.category !== categoryFilter) return false;
      if (yearFilter && e.academicYear !== yearFilter) return false;
      if (monthFilter) {
        const m = new Date(e.startDate).getMonth() + 1;
        if (String(m) !== monthFilter) return false;
      }
      return true;
    });
  }, [events, categoryFilter, yearFilter, monthFilter]);

  const handlePdfUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingPdf(true);
    setImportBanner(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      if (academicYearInput) fd.append('academicYear', academicYearInput);
      if (semesterInput) fd.append('semester', semesterInput);

      const res = await apiClient.post<{
        success: boolean;
        data: {
          duplicateDocument: boolean;
          draftEvents: AcademicEventItem[];
          diff: { newCount: number; updatedCount: number; unchangedCount: number };
          message: string;
        };
      }>('/department-admin/academic-calendar/import', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const d = res.data.data;
      setImportBanner(
        `${d.message} (New: ${d.diff.newCount}, Updated: ${d.diff.updatedCount}, Unchanged: ${d.diff.unchangedCount})`
      );
      setSelectedDraftIds(d.draftEvents.map((ev) => ev._id));
      await queryClient.invalidateQueries({ queryKey: ['admin-academic-events'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-calendar-docs'] });
    } catch (err: unknown) {
      setImportBanner(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to import academic calendar PDF.'
      );
    } finally {
      setUploadingPdf(false);
      if (pdfInputRef.current) pdfInputRef.current.value = '';
    }
  };

  const handlePublishApproved = async () => {
    const ids = selectedDraftIds.length > 0 ? selectedDraftIds : draftEvents.map((d) => d._id);
    if (ids.length === 0) return;
    setPublishing(true);
    setConflictWarnings([]);
    try {
      const res = await apiClient.post<{
        success: boolean;
        data: {
          publishedCount: number;
          affectedTeacherCount: number;
          conflictWarnings: string[];
        };
      }>('/department-admin/academic-calendar/publish', { eventIds: ids });

      setImportBanner(
        `Published ${res.data.data.publishedCount} official event(s) and synchronized to ${res.data.data.affectedTeacherCount} teacher(s).`
      );
      if (res.data.data.conflictWarnings.length > 0) {
        setConflictWarnings(res.data.data.conflictWarnings);
      }
      setSelectedDraftIds([]);
      await queryClient.invalidateQueries({ queryKey: ['admin-academic-events'] });
      await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
    } finally {
      setPublishing(false);
    }
  };

  const handleCreateOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setConflictWarnings([]);
    try {
      if (editingEvent) {
        const res = await apiClient.patch<{
          success: boolean;
          data: { sync: { conflictWarnings: string[] } };
        }>(`/department-admin/academic-events/${editingEvent._id}`, {
          ...form,
          endDate: form.endDate || form.startDate,
          startTime: form.startTime || null,
          endTime: form.endTime || null,
          isAllDay: !form.startTime,
        });
        if (res.data.data.sync.conflictWarnings.length > 0) {
          setConflictWarnings(res.data.data.sync.conflictWarnings);
        }
        setEditingEvent(null);
      } else {
        const res = await apiClient.post<{
          success: boolean;
          data: { sync: { conflictWarnings: string[] } };
        }>('/department-admin/academic-events', {
          ...form,
          endDate: form.endDate || form.startDate,
          startTime: form.startTime || null,
          endTime: form.endTime || null,
          isAllDay: !form.startTime,
          targetAudience: 'ALL_FACULTY',
        });
        if (res.data.data.sync.conflictWarnings.length > 0) {
          setConflictWarnings(res.data.data.sync.conflictWarnings);
        }
        setShowCreateModal(false);
      }
      await queryClient.invalidateQueries({ queryKey: ['admin-academic-events'] });
      await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEvent = async (eventId: string) => {
    await apiClient.delete(`/department-admin/academic-events/${eventId}`);
    setSelectedEvent(null);
    await queryClient.invalidateQueries({ queryKey: ['admin-academic-events'] });
    await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
  };

  const openPdfPreview = async (docId: string) => {
    const res = await apiClient.get(`/department-admin/academic-calendar/documents/${docId}/file`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const openEditModal = (ev: AcademicEventItem) => {
    setEditingEvent(ev);
    setForm({
      title: ev.title,
      description: ev.description || '',
      category: ev.category,
      startDate: new Date(ev.startDate).toISOString().slice(0, 10),
      endDate: new Date(ev.endDate).toISOString().slice(0, 10),
      startTime: ev.startTime || '',
      endTime: ev.endTime || '',
      academicYear: ev.academicYear || '2026-2027',
      semester: ev.semester || '',
      venue: ev.venue || '',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Overall Academic Calendar</h1>
          <p className="text-sm text-slate-500">
            Import the official academic calendar PDF, verify extracted dates, and publish to
            automatically synchronize teachers&apos; My Calendar.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingEvent(null);
            setForm({
              title: '',
              description: '',
              category: 'ACADEMIC_ACTIVITY',
              startDate: '',
              endDate: '',
              startTime: '',
              endTime: '',
              academicYear: '2026-2027',
              semester: '',
              venue: '',
            });
            setShowCreateModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Add Manual Event
        </button>
      </div>

      {/* Official Academic Calendar PDF Import Panel */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Official Academic Calendar PDF Import
            </h2>
            <p className="text-xs text-slate-500">
              Upload your official PDF (e.g., <code>2026 - 2027 ACADEMIC CALENDAR.pdf</code>).
              Extracted events remain in Draft Review until approved and published.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={academicYearInput}
              onChange={(e) => setAcademicYearInput(e.target.value)}
              placeholder="Academic Year (2026-2027)"
              className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <select
              value={semesterInput}
              onChange={(e) => setSemesterInput(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="">Full Year</option>
              <option value="ODD">Odd Semester</option>
              <option value="EVEN">Even Semester</option>
            </select>
            <input
              ref={pdfInputRef}
              type="file"
              accept=".pdf"
              className="hidden"
              onChange={(e) => void handlePdfUpload(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploadingPdf}
              onClick={() => pdfInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadingPdf ? 'Extracting PDF...' : 'Upload Academic Calendar PDF'}
            </button>
          </div>
        </div>

        {importBanner && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
            {importBanner}
          </div>
        )}

        {sourceDocs && sourceDocs.length > 0 && (
          <div className="border-t border-slate-100 pt-3 flex flex-wrap gap-2">
            {sourceDocs.map((doc) => (
              <button
                key={doc._id}
                type="button"
                onClick={() => void openPdfPreview(doc._id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <FileText className="h-3.5 w-3.5 text-blue-700" />
                <span>{doc.originalName}</span>
                <ExternalLink className="h-3 w-3 text-slate-400" />
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Pending Review / Approval Queue */}
      {draftEvents.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/40 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Pending Verification ({draftEvents.length} extracted event(s))
              </h2>
              <p className="text-xs text-slate-600">
                Review and correct dates or titles before publishing to teachers&apos; calendars.
              </p>
            </div>
            <button
              type="button"
              disabled={publishing}
              onClick={handlePublishApproved}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {publishing ? 'Publishing & Syncing...' : 'Approve & Publish Selected'}
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-amber-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 w-8">
                    <input
                      type="checkbox"
                      checked={selectedDraftIds.length === draftEvents.length}
                      onChange={(e) =>
                        setSelectedDraftIds(
                          e.target.checked ? draftEvents.map((d) => d._id) : []
                        )
                      }
                    />
                  </th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Day</th>
                  <th className="px-3 py-2.5">Event Name</th>
                  <th className="px-3 py-2.5">Category</th>
                  <th className="px-3 py-2.5">Month</th>
                  <th className="px-3 py-2.5">Verification Status</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftEvents.map((ev) => {
                  const d = new Date(ev.startDate);
                  const dayName = new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(d);
                  const monthName = new Intl.DateTimeFormat('en-IN', {
                    month: 'short',
                    year: 'numeric',
                  }).format(d);
                  return (
                    <tr key={ev._id}>
                      <td className="px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={selectedDraftIds.includes(ev._id)}
                          onChange={() =>
                            setSelectedDraftIds((prev) =>
                              prev.includes(ev._id)
                                ? prev.filter((id) => id !== ev._id)
                                : [...prev, ev._id]
                            )
                          }
                        />
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">
                        {formatISTDate(ev.startDate)}
                        {ev.endDate && ev.endDate.slice(0, 10) !== ev.startDate.slice(0, 10)
                          ? ` – ${formatISTDate(ev.endDate)}`
                          : ''}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{dayName}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {ev.title}
                        {ev.needsDateVerification && (
                          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-800">
                            Tentative / Verify
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={ev.category} />
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{monthName}</td>
                      <td className="px-3 py-2.5">
                        <StatusBadge value={ev.verificationStatus} />
                      </td>
                      <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(ev)}
                          className="rounded border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50"
                        >
                          <Edit2 className="h-3 w-3 inline" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await apiClient.post('/department-admin/academic-calendar/publish', {
                              eventIds: [ev._id],
                            });
                            await queryClient.invalidateQueries({
                              queryKey: ['admin-academic-events'],
                            });
                          }}
                          className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-emerald-700 hover:bg-emerald-100"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCancelEvent(ev._id)}
                          className="rounded border border-rose-200 px-2 py-1 text-rose-600 hover:bg-rose-50"
                        >
                          Reject
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {conflictWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 space-y-1">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            Timetable Conflict Warnings Detected
          </div>
          <ul className="list-disc pl-5 text-xs space-y-0.5">
            {conflictWarnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Filters & Category Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Months</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                {new Intl.DateTimeFormat('en-IN', { month: 'long' }).format(new Date(2026, i, 1))}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">All Categories</option>
            {ALL_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
          <input
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
            placeholder="Filter Academic Year"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs w-40"
          />
        </div>

        <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Academic Activity
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Examination
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Holiday
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-purple-600" /> Faculty Meeting
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> Workshop
          </span>
        </div>
      </div>

      {/* Published Events */}
      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : publishedEvents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No academic events available.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {publishedEvents.map((ev) => (
            <div
              key={ev._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedEvent(ev)}
                  className="text-left font-semibold text-slate-900 hover:text-blue-700"
                >
                  {ev.title}
                </button>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    CATEGORY_COLORS[ev.category] || 'bg-slate-600 text-white'
                  }`}
                >
                  {ev.category.replace(/_/g, ' ')}
                </span>
              </div>
              {ev.description && <p className="text-xs text-slate-600">{ev.description}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1">
                <div className="flex flex-wrap gap-3">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatISTDate(ev.startDate)}
                    {ev.endDate && ev.endDate !== ev.startDate
                      ? ` – ${formatISTDate(ev.endDate)}`
                      : ''}
                    {ev.startTime ? ` (${ev.startTime}–${ev.endTime || ''})` : ''}
                  </span>
                  {ev.venue && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {ev.venue}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(ev)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100"
                    title="Edit event"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCancelEvent(ev._id)}
                    className="rounded p-1 text-rose-600 hover:bg-rose-50"
                    title="Cancel event"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Event Detail Modal */}
      {selectedEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <StatusBadge value={selectedEvent.category} />
                <h2 className="mt-2 text-lg font-bold text-slate-900">{selectedEvent.title}</h2>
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
              <div className="flex justify-between">
                <dt className="text-slate-500">Academic Year / Semester</dt>
                <dd className="font-medium text-slate-900">
                  {selectedEvent.academicYear || '—'} {selectedEvent.semester ? `(${selectedEvent.semester})` : ''}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Verification Status</dt>
                <dd className="font-medium text-emerald-700">{selectedEvent.verificationStatus}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Last Updated</dt>
                <dd className="text-slate-700">{formatISTDateTime(selectedEvent.updatedAt)}</dd>
              </div>
              {selectedEvent.sourceDocumentId && (
                <div className="flex justify-between items-center pt-1">
                  <dt className="text-slate-500">Source PDF</dt>
                  <dd>
                    <button
                      type="button"
                      onClick={() => void openPdfPreview(selectedEvent.sourceDocumentId!._id)}
                      className="inline-flex items-center gap-1 text-blue-700 font-medium hover:underline"
                    >
                      {selectedEvent.sourceDocumentId.originalName}
                      <ExternalLink className="h-3 w-3" />
                    </button>
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </div>
      )}

      {/* Create / Edit Event Modal */}
      {(showCreateModal || editingEvent) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateOrEdit}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              {editingEvent ? 'Edit Academic Event' : 'Add Official Academic Event'}
            </h2>
            <input
              required
              placeholder="Event Title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              placeholder="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <input
                placeholder="Venue (optional)"
                value={form.venue}
                onChange={(e) => setForm({ ...form, venue: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Academic Year (2026-2027)"
                value={form.academicYear}
                onChange={(e) => setForm({ ...form, academicYear: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={form.semester}
                onChange={(e) => setForm({ ...form, semester: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Full Year</option>
                <option value="ODD">Odd Semester</option>
                <option value="EVEN">Even Semester</option>
              </select>
              <input
                type="time"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="time"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setEditingEvent(null);
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : editingEvent ? 'Save & Sync' : 'Publish & Sync'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
