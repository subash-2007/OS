import React, { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Upload,
  FileText,
  Download,
  RefreshCw,
  CheckSquare,
  Calendar,
  ChevronDown,
  ChevronUp,
  Edit3,
  X,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDateTime } from '../../utils/date';

interface ExtractedTask {
  title: string;
  description?: string;
  taskCategory?: string;
  assignedTo?: string | null;
  requiresTeacherAction?: boolean;
  deadline?: string | null;
  eventDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  urgencyScore?: number;
  importanceScore?: number;
}

interface DocumentExtractedInfo {
  documentCategory?: string;
  documentType?: string | null;
  title?: string;
  mainSubject?: string | null;
  issuingAuthority?: string | null;
  issueDate?: string | null;
  department?: string | null;
  responsiblePerson?: string | null;
  documentPurpose?: string | null;
  whyIssued?: string | null;
  whatDocumentSays?: string | null;
  venue?: string | null;
  targetAudience?: string | null;
  importantInstructions?: string | null;
  domainClassification?: string;
  urgencyLevel?: string;
  actionRequired?: boolean;
  deadlineAvailable?: boolean;
  meetingAvailable?: boolean;
  importantDetails?: {
    dates?: string[];
    times?: string[];
    venues?: string[];
    people?: string[];
    departments?: string[];
    contactInfo?: string | null;
  };
  teacherResponsibilities?: string[];
  importantPoints?: string[];
  aiRecommendations?: string[];
  unclearInformation?: string | null;
  confidence?: number;
  tasks?: ExtractedTask[];
}

interface DocumentItem {
  _id: string;
  name: string;
  originalName: string;
  fileType: string;
  fileSize: number;
  processingStatus: string;
  extractedText?: string;
  aiSummary?: string;
  errorMessage?: string;
  createdAt: string;
  extractedInformation?: DocumentExtractedInfo | null;
  relatedTaskIds?: Array<{ _id: string; title: string; overallStatus: string }>;
}

const NOT_MENTIONED = 'Not mentioned in the document';

export const DocumentIntelligencePage: React.FC = () => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<DocumentItem | null>(null);
  const [editableTasks, setEditableTasks] = useState<ExtractedTask[]>([]);
  const [selectedTaskIdxs, setSelectedTaskIdxs] = useState<number[]>([]);
  const [ignoredIdxs, setIgnoredIdxs] = useState<number[]>([]);
  const [editingTaskIdx, setEditingTaskIdx] = useState<number | null>(null);
  const [showRawText, setShowRawText] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const { data: documents, isLoading } = useQuery({
    queryKey: ['teacher-documents'],
    queryFn: async () =>
      (await apiClient.get<{ success: boolean; data: DocumentItem[] }>('/teacher/documents'))
        .data.data,
  });

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setNotice(null);
    setError(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));

      const res = await apiClient.post<{
        success: boolean;
        data: Array<{ document: DocumentItem; duplicateDetected: boolean }>;
      }>('/teacher/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const dupCount = res.data.data.filter((d) => d.duplicateDetected).length;
      const newCount = res.data.data.length - dupCount;
      setNotice(
        `Processed ${newCount} new document(s)${
          dupCount > 0 ? `, linked ${dupCount} duplicate file(s) to existing records` : ''
        }.`
      );
      await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });

      const firstDoc = res.data.data[0]?.document;
      if (firstDoc?.extractedInformation) {
        openAnalysis(firstDoc);
      }
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Upload failed'
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDownload = async (doc: DocumentItem) => {
    const res = await apiClient.get(`/teacher/documents/${doc._id}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', doc.originalName);
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleRetry = async (docId: string) => {
    setRetryingId(docId);
    setError(null);
    try {
      await apiClient.post(`/teacher/documents/${docId}/reprocess`);
      setNotice('Document reprocessed successfully.');
      await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Reprocess failed.'
      );
    } finally {
      setRetryingId(null);
    }
  };

  const openAnalysis = (doc: DocumentItem) => {
    setSelectedDoc(doc);
    const tasks = doc.extractedInformation?.tasks ?? [];
    setEditableTasks(tasks.map((t) => ({ ...t })));
    setSelectedTaskIdxs(tasks.map((_, i) => i));
    setIgnoredIdxs([]);
    setEditingTaskIdx(null);
    setShowRawText(false);
  };

  const createSingleTask = async (t: ExtractedTask) => {
    if (!selectedDoc) return;
    await apiClient.post(`/teacher/documents/${selectedDoc._id}/add-tasks`, {
      tasks: [
        {
          title: t.title,
          description: t.description,
          taskCategory: t.taskCategory,
          deadline: t.deadline,
          priority:
            (t.urgencyScore ?? 50) >= 80
              ? 'CRITICAL'
              : (t.urgencyScore ?? 50) >= 60
                ? 'HIGH'
                : 'MEDIUM',
        },
      ],
    });
    setNotice(`Task "${t.title}" added to Task Schedule.`);
    await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
  };

  const addSingleEvent = async (t: ExtractedTask) => {
    if (!selectedDoc || !(t.eventDate || t.deadline)) return;
    await apiClient.post(`/teacher/documents/${selectedDoc._id}/add-events`, {
      events: [
        {
          title: t.title,
          description: t.description,
          eventDate: t.eventDate || t.deadline,
          startTime: t.startTime,
          endTime: t.endTime,
          venue: selectedDoc.extractedInformation?.venue,
        },
      ],
    });
    setNotice(`Event "${t.title}" added to My Calendar.`);
    await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
  };

  const handleAddSelectedTasks = async () => {
    if (!selectedDoc) return;
    const chosen = selectedTaskIdxs
      .filter((i) => !ignoredIdxs.includes(i))
      .map((idx) => editableTasks[idx])
      .filter(Boolean);
    if (chosen.length === 0) return;

    await apiClient.post(`/teacher/documents/${selectedDoc._id}/add-tasks`, {
      tasks: chosen.map((t) => ({
        title: t.title,
        description: t.description,
        taskCategory: t.taskCategory,
        deadline: t.deadline,
        priority:
          (t.urgencyScore ?? 50) >= 80
            ? 'CRITICAL'
            : (t.urgencyScore ?? 50) >= 60
              ? 'HIGH'
              : 'MEDIUM',
      })),
    });
    setNotice(`Added ${chosen.length} task(s) to Task Schedule.`);
    await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
  };

  const handleAddSelectedEvents = async () => {
    if (!selectedDoc) return;
    const chosen = selectedTaskIdxs
      .filter((i) => !ignoredIdxs.includes(i))
      .map((idx) => editableTasks[idx])
      .filter((t) => Boolean(t && (t.eventDate || t.deadline)));
    if (chosen.length === 0) return;

    await apiClient.post(`/teacher/documents/${selectedDoc._id}/add-events`, {
      events: chosen.map((t) => ({
        title: t.title,
        description: t.description,
        eventDate: t.eventDate || t.deadline,
        startTime: t.startTime,
        endTime: t.endTime,
        venue: selectedDoc.extractedInformation?.venue,
      })),
    });
    setNotice(`Added ${chosen.length} event(s) to My Calendar.`);
    await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
  };

  const info = selectedDoc?.extractedInformation;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Document Intelligence</h1>
        <p className="text-sm text-slate-500">
          Upload PDF, DOCX, Excel, or scanned documents for detailed AI Document Understanding,
          responsibility extraction, and calendar synchronization.
        </p>
      </div>

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging ? 'border-blue-600 bg-blue-50/50' : 'border-slate-300 bg-white'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt"
          onChange={(e) => void handleFiles(e.target.files)}
          className="hidden"
        />
        <Upload className="mx-auto h-10 w-10 text-blue-700" />
        <p className="mt-3 text-sm font-semibold text-slate-900">
          {uploading ? 'Uploading and analyzing documents...' : 'Drag & drop academic documents here'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports PDF, DOC, DOCX, XLS, XLSX, JPG, PNG, TXT (max 15 MB per file)
        </p>
        <button
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          className="mt-4 rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Browse Local Files
        </button>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : !documents?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No documents uploaded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {documents.map((doc) => (
            <div
              key={doc._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-5 w-5 text-blue-700 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{doc.originalName}</p>
                    <p className="text-xs text-slate-500">
                      {doc.fileType} • {(doc.fileSize / 1024).toFixed(1)} KB • Uploaded{' '}
                      {formatISTDateTime(doc.createdAt)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={doc.processingStatus} />
                  {doc.extractedInformation && (
                    <button
                      type="button"
                      onClick={() => openAnalysis(doc)}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700"
                    >
                      AI Document Understanding
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={retryingId === doc._id}
                    onClick={() => void handleRetry(doc._id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> {retryingId === doc._id ? 'Retrying...' : 'Retry'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(doc)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </button>
                </div>
              </div>

              {doc.aiSummary && (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <span>{doc.aiSummary}</span>
                </div>
              )}

              {doc.relatedTaskIds && doc.relatedTaskIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {doc.relatedTaskIds.map((t) => (
                    <span
                      key={t._id}
                      className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700"
                    >
                      Task Linked: {t.title}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Detailed AI Document Understanding Modal */}
      {selectedDoc && info && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  AI Document Understanding
                </p>
                <h2 className="text-xl font-bold text-slate-900 mt-0.5">
                  {info.title || selectedDoc.originalName}
                </h2>
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-medium">
                  <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-blue-800">
                    {info.documentType || info.documentCategory || 'Document'}
                  </span>
                  <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-slate-700">
                    {info.domainClassification || 'Academic'}
                  </span>
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800">
                    Urgency: {info.urgencyLevel || 'Medium'}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    Action Required: {info.actionRequired ? 'Yes' : 'No'}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    Deadline Available: {info.deadlineAvailable ? 'Yes' : 'No'}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    Meeting Available: {info.meetingAvailable ? 'Yes' : 'No'}
                  </span>
                  {info.confidence !== undefined && (
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-emerald-800">
                      Confidence: {Math.round(info.confidence * 100)}%
                    </span>
                  )}
                </div>
              </div>
              <button type="button" onClick={() => setSelectedDoc(null)}>
                <X className="h-5 w-5 text-slate-500 hover:text-slate-800" />
              </button>
            </div>

            {/* 1. Document Overview */}
            <section className="rounded-xl border border-slate-200 p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                1. Document Overview
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Document Category</dt>
                  <dd className="font-semibold text-slate-900">{info.documentCategory || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Main Subject</dt>
                  <dd className="font-semibold text-slate-900">{info.mainSubject || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issuing Authority</dt>
                  <dd className="font-semibold text-slate-900">{info.issuingAuthority || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Date of Issue</dt>
                  <dd className="font-semibold text-slate-900">{info.issueDate || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-semibold text-slate-900">{info.department || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Target Audience</dt>
                  <dd className="font-semibold text-slate-900">{info.targetAudience || NOT_MENTIONED}</dd>
                </div>
              </dl>
            </section>

            {/* 2 & 3. What This Document Is About & Detailed Explanation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2 text-xs">
                <h3 className="font-bold uppercase tracking-wide text-slate-700">
                  2. What This Document Is About
                </h3>
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Purpose: </span>
                  {info.documentPurpose || selectedDoc.aiSummary || NOT_MENTIONED}
                </p>
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Why Issued: </span>
                  {info.whyIssued || NOT_MENTIONED}
                </p>
              </section>

              <section className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2 text-xs">
                <h3 className="font-bold uppercase tracking-wide text-blue-900">
                  3. Detailed Explanation (AI Interpretation)
                </h3>
                <p className="text-slate-800 leading-relaxed">
                  {info.whatDocumentSays || selectedDoc.aiSummary || NOT_MENTIONED}
                </p>
              </section>
            </div>

            {/* 4. Important Information Extracted */}
            <section className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                4. Important Information Extracted (Facts from Document)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <span className="text-slate-500">Dates:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {info.importantDetails?.dates?.length ? info.importantDetails.dates.join(', ') : NOT_MENTIONED}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Times:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {info.importantDetails?.times?.length ? info.importantDetails.times.join(', ') : NOT_MENTIONED}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Venues:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {info.importantDetails?.venues?.length
                      ? info.importantDetails.venues.join(', ')
                      : info.venue || NOT_MENTIONED}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">People / Designations:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {info.importantDetails?.people?.length
                      ? info.importantDetails.people.join(', ')
                      : info.responsiblePerson || NOT_MENTIONED}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Contact Info:</span>{' '}
                  <span className="font-medium text-slate-900">
                    {info.importantDetails?.contactInfo || NOT_MENTIONED}
                  </span>
                </div>
              </div>
            </section>

            {/* 5 & 6. Key Instructions & Teacher Responsibilities */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
                <h3 className="font-bold uppercase tracking-wide text-amber-900">
                  5. Key Instructions & Highlights
                </h3>
                {info.importantPoints?.length ? (
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {info.importantPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700">{info.importantInstructions || NOT_MENTIONED}</p>
                )}
              </section>

              <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                <h3 className="font-bold uppercase tracking-wide text-emerald-900">
                  6. Teacher Responsibilities
                </h3>
                {info.teacherResponsibilities?.length ? (
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {info.teacherResponsibilities.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700">{NOT_MENTIONED}</p>
                )}
              </section>
            </div>

            {/* 7 & 8. Action Items & Deadlines */}
            <section className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                7. Action Items & Deadlines (Approval Required Before Saving)
              </h3>
              {editableTasks.length === 0 ? (
                <p className="text-slate-500">No actionable tasks detected in this document.</p>
              ) : (
                <div className="space-y-2">
                  {editableTasks.map((t, idx) => {
                    const ignored = ignoredIdxs.includes(idx);
                    return (
                      <div
                        key={idx}
                        className={`rounded-lg border p-3 space-y-2 ${
                          ignored ? 'border-slate-200 bg-slate-50 opacity-50' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                            <input
                              type="checkbox"
                              disabled={ignored}
                              checked={!ignored && selectedTaskIdxs.includes(idx)}
                              onChange={(e) => {
                                if (e.target.checked) setSelectedTaskIdxs((p) => [...p, idx]);
                                else setSelectedTaskIdxs((p) => p.filter((x) => x !== idx));
                              }}
                            />
                            <div>
                              <p className="font-semibold text-slate-900">{t.title}</p>
                              {t.description && <p className="text-slate-600 mt-0.5">{t.description}</p>}
                              <div className="flex flex-wrap gap-3 mt-1 text-[11px] text-slate-500">
                                <span>Deadline: {t.deadline || NOT_MENTIONED}</span>
                                {t.eventDate && <span>Event: {t.eventDate}</span>}
                                {t.startTime && <span>Time: {t.startTime}</span>}
                                {t.assignedTo && <span>Assigned: {t.assignedTo}</span>}
                              </div>
                            </div>
                          </label>

                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={ignored}
                              onClick={() => void createSingleTask(t)}
                              className="rounded border border-slate-300 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Create Task
                            </button>
                            {(t.eventDate || t.deadline) && (
                              <button
                                type="button"
                                disabled={ignored}
                                onClick={() => void addSingleEvent(t)}
                                className="rounded border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
                              >
                                Add to Calendar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setEditingTaskIdx(editingTaskIdx === idx ? null : idx)}
                              className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600"
                            >
                              <Edit3 className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setIgnoredIdxs((p) =>
                                  p.includes(idx) ? p.filter((x) => x !== idx) : [...p, idx]
                                )
                              }
                              className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-500 hover:text-rose-700"
                            >
                              {ignored ? 'Restore' : 'Ignore'}
                            </button>
                          </div>
                        </div>

                        {editingTaskIdx === idx && (
                          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-2">
                            <input
                              value={t.title}
                              onChange={(e) => {
                                const next = [...editableTasks];
                                next[idx] = { ...t, title: e.target.value };
                                setEditableTasks(next);
                              }}
                              className="flex-1 min-w-[180px] rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                            <input
                              type="date"
                              value={t.deadline || ''}
                              onChange={(e) => {
                                const next = [...editableTasks];
                                next[idx] = { ...t, deadline: e.target.value || null };
                                setEditableTasks(next);
                              }}
                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleAddSelectedTasks()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <CheckSquare className="h-3.5 w-3.5" /> Add Selected Actions to Task Schedule
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleAddSelectedEvents()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Calendar className="h-3.5 w-3.5" /> Add Selected Events to My Calendar
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* 9. AI Recommendations */}
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                8. AI Recommendations & Clarifications
              </h3>
              {info.aiRecommendations?.length ? (
                <ul className="list-disc pl-4 space-y-1 text-slate-700">
                  {info.aiRecommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-600">{NOT_MENTIONED}</p>
              )}
              {info.unclearInformation && (
                <p className="text-amber-800 pt-1">
                  <span className="font-semibold">Unclear / Missing Details: </span>
                  {info.unclearInformation}
                </p>
              )}
            </section>

            {/* 10. Original Extracted Text (Expandable) */}
            <section className="rounded-xl border border-slate-200 p-4 text-xs">
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className="flex w-full items-center justify-between font-bold uppercase tracking-wide text-slate-700"
              >
                <span>9. Original Extracted Text (Verification)</span>
                {showRawText ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showRawText && (
                <pre className="mt-3 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 text-[11px] text-slate-100">
                  {selectedDoc.extractedText || NOT_MENTIONED}
                </pre>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
