import React, { useMemo, useRef, useState } from 'react';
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
  Copy,
  Search,
  Send,
  Trash2,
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
  targetAudience?: string | null;
  requiresTeacherAction?: boolean;
  deadline?: string | null;
  eventDate?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  requiredDocuments?: string | null;
  consequenceIfMissed?: string | null;
  sourceLocation?: string | null;
  urgencyScore?: number;
  importanceScore?: number;
}

interface DocumentQAEntry {
  question: string;
  answer: string;
  pageReferences: string[];
  createdAt: string;
}

interface DocumentExtractedInfo {
  documentCategory?: string;
  documentType?: string | null;
  title?: string;
  mainSubject?: string | null;
  referenceNumber?: string | null;
  issuingAuthority?: string | null;
  institution?: string | null;
  issueDate?: string | null;
  effectiveDate?: string | null;
  department?: string | null;
  responsiblePerson?: string | null;
  documentPurpose?: string | null;
  whyIssued?: string | null;
  whyItMatters?: string | null;
  whatDocumentSays?: string | null;
  venue?: string | null;
  targetAudience?: string | null;
  importantInstructions?: string | null;
  domainClassification?: string;
  urgencyLevel?: string;
  actionRequired?: boolean;
  deadlineAvailable?: boolean;
  meetingAvailable?: boolean;
  sections?: Array<{ heading: string; explanation: string; pageReference?: string | null }>;
  importantDates?: Array<{
    date: string;
    label: string;
    category: string;
    context?: string | null;
    pageReference?: string | null;
  }>;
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
  mandatoryInstructions?: string[];
  optionalRecommendations?: string[];
  restrictionsAndConditions?: string[];
  requiredApprovals?: string[];
  risksAndPriorities?: Array<{
    item: string;
    severity: string;
    isExplicitlyStated: boolean;
    consequence?: string | null;
    pageReference?: string | null;
  }>;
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
  pageCount?: number | null;
  processingStatus: string;
  processingStage?: string;
  progressPercentage?: number;
  processingTimeMs?: number | null;
  isPartial?: boolean;
  extractedText?: string;
  aiSummary?: string;
  errorMessage?: string;
  createdAt: string;
  qaHistory?: DocumentQAEntry[];
  extractedInformation?: DocumentExtractedInfo | null;
  relatedTaskIds?: Array<{ _id: string; title: string; overallStatus: string }>;
}

const NOT_MENTIONED = 'Not specified';

const STAGE_LABELS: Record<string, string> = {
  UPLOADED: 'Uploaded (queued)',
  VALIDATING: 'Validating file',
  EXTRACTING: 'Extracting document',
  OCR_PROCESSING: 'Running multimodal OCR',
  PREPARING_CONTEXT: 'Preparing document context',
  AI_ANALYZING: 'Gemini AI analysis',
  VALIDATING_RESULT: 'Validating AI response',
  SAVING_ANALYSIS: 'Saving analysis',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
  RETRYING: 'Retrying processing',
};

export const DocumentIntelligencePage: React.FC = () => {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [editableTasks, setEditableTasks] = useState<ExtractedTask[]>([]);
  const [selectedTaskIdxs, setSelectedTaskIdxs] = useState<number[]>([]);
  const [ignoredIdxs, setIgnoredIdxs] = useState<number[]>([]);
  const [editingTaskIdx, setEditingTaskIdx] = useState<number | null>(null);
  const [analysisSearch, setAnalysisSearch] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  const { data: documents, isLoading } = useQuery({
    queryKey: ['teacher-documents'],
    queryFn: async () =>
      (await apiClient.get<{ success: boolean; data: DocumentItem[] }>('/teacher/documents'))
        .data.data,
    refetchInterval: (query) => {
      const list = query.state.data;
      const hasInFlight =
        Array.isArray(list) &&
        list.some((d) => d.processingStatus === 'PROCESSING' || d.processingStatus === 'PENDING');
      return hasInFlight ? 2000 : false;
    },
  });

  const selectedDoc = useMemo(
    () => documents?.find((d) => d._id === selectedDocId) ?? null,
    [documents, selectedDocId]
  );

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setUploadPercent(0);
    setNotice(null);
    setError(null);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));

      const res = await apiClient.post<{
        success: boolean;
        data: Array<{ document: DocumentItem; duplicateDetected: boolean; cacheHit?: boolean }>;
      }>('/teacher/documents/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) setUploadPercent(Math.round((evt.loaded * 100) / evt.total));
        },
      });

      const dupCount = res.data.data.filter((d) => d.duplicateDetected).length;
      const cachedCount = res.data.data.filter((d) => d.cacheHit).length;
      const queuedCount = res.data.data.filter(
        (d) => d.document.processingStatus === 'PROCESSING'
      ).length;

      setNotice(
        `Uploaded ${res.data.data.length} file(s)${
          queuedCount > 0 ? ` (${queuedCount} processing in background)` : ''
        }${cachedCount > 0 ? ` (${cachedCount} instant cache hit)` : ''}${
          dupCount > 0 ? ` (${dupCount} duplicate linked)` : ''
        }.`
      );
      await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });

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
      setUploadPercent(0);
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
      await apiClient.post(`/teacher/documents/${docId}/retry`);
      setNotice('Document retry started.');
      await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Retry failed.'
      );
    } finally {
      setRetryingId(null);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!window.confirm('Delete this document and its analysis?')) return;
    await apiClient.delete(`/teacher/documents/${docId}`);
    if (selectedDocId === docId) setSelectedDocId(null);
    await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
  };

  const openAnalysis = (doc: DocumentItem) => {
    setSelectedDocId(doc._id);
    const tasks = doc.extractedInformation?.tasks ?? [];
    setEditableTasks(tasks.map((t) => ({ ...t })));
    setSelectedTaskIdxs(tasks.map((_, i) => i));
    setIgnoredIdxs([]);
    setEditingTaskIdx(null);
    setAnalysisSearch('');
    setShowRawText(false);
    setQaError(null);
  };

  const handleAskDocument = async (questionText?: string) => {
    const q = (questionText ?? qaInput).trim();
    if (!q || !selectedDoc || qaLoading) return;
    setQaLoading(true);
    setQaError(null);
    try {
      await apiClient.post(`/teacher/documents/${selectedDoc._id}/ask`, { question: q });
      if (!questionText) setQaInput('');
      await queryClient.invalidateQueries({ queryKey: ['teacher-documents'] });
    } catch (err: unknown) {
      setQaError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to answer question.'
      );
    } finally {
      setQaLoading(false);
    }
  };

  const buildAnalysisMarkdown = (doc: DocumentItem) => {
    const info = doc.extractedInformation;
    if (!info) return doc.aiSummary || '';
    return [
      `# ${info.title || doc.originalName}`,
      `Category: ${info.documentCategory || NOT_MENTIONED}`,
      `Issuing Authority: ${info.issuingAuthority || NOT_MENTIONED}`,
      `Issue Date: ${info.issueDate || NOT_MENTIONED}`,
      '',
      '## Executive Summary',
      info.whatDocumentSays || doc.aiSummary || NOT_MENTIONED,
      '',
      '## Teacher Responsibilities',
      ...(info.teacherResponsibilities?.map((r) => `- ${r}`) ?? [`- ${NOT_MENTIONED}`]),
      '',
      '## Action Items',
      ...(info.tasks?.map(
        (t) => `- ${t.title} (Deadline: ${t.deadline || NOT_MENTIONED}, Source: ${t.sourceLocation || 'N/A'})`
      ) ?? []),
    ].join('\n');
  };

  const handleCopyAnalysis = async () => {
    if (!selectedDoc) return;
    await navigator.clipboard.writeText(buildAnalysisMarkdown(selectedDoc));
    setNotice('Analysis copied to clipboard.');
  };

  const handleDownloadAnalysis = () => {
    if (!selectedDoc) return;
    const blob = new Blob([buildAnalysisMarkdown(selectedDoc)], { type: 'text/markdown' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${selectedDoc.name}-analysis.md`);
    document.body.appendChild(link);
    link.click();
    link.remove();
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
  const searchLower = analysisSearch.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Document Intelligence</h1>
        <p className="text-sm text-slate-500">
          High-speed academic document extraction, chunked multi-page AI analysis, and grounded
          Document Q&amp;A.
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
          {uploading
            ? `Uploading document (${uploadPercent}%)...`
            : 'Drag & drop academic documents here'}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Supports PDF, DOC, DOCX, XLS, XLSX, JPG, PNG, TXT (max 15 MB per file)
        </p>
        {uploading && (
          <div className="mx-auto mt-3 h-2 w-64 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full bg-blue-600 transition-all"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        )}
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
          {documents.map((doc) => {
            const isProcessing =
              doc.processingStatus === 'PROCESSING' || doc.processingStatus === 'PENDING';
            const stageLabel =
              STAGE_LABELS[doc.processingStage || ''] || doc.processingStage || 'Processing';
            const pct = doc.progressPercentage ?? (doc.processingStatus === 'PROCESSED' ? 100 : 15);

            return (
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
                        {doc.fileType} • {(doc.fileSize / 1024).toFixed(1)} KB
                        {doc.pageCount ? ` • ${doc.pageCount} page(s)` : ''}
                        {doc.processingTimeMs
                          ? ` • ${(doc.processingTimeMs / 1000).toFixed(1)}s`
                          : ''}{' '}
                        • {formatISTDateTime(doc.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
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
                      <RefreshCw className="h-3.5 w-3.5" />{' '}
                      {retryingId === doc._id ? 'Retrying...' : 'Retry'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownload(doc)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" /> Download
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(doc._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-500 hover:text-rose-700"
                      title="Delete document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isProcessing && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-medium text-blue-700">
                      <span>
                        {stageLabel} • Elapsed:{' '}
                        {Math.max(
                          0,
                          Math.floor((Date.now() - new Date(doc.createdAt).getTime()) / 1000)
                        )}
                        s
                      </span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}

                {doc.processingStatus === 'FAILED' && doc.errorMessage && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800">
                    {doc.errorMessage}
                    {doc.isPartial && ' (Partial text was preserved — click Retry to re-analyze.)'}
                  </div>
                )}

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
            );
          })}
        </div>
      )}

      {/* 10-Section Analysis & Q&A Dashboard Modal */}
      {selectedDoc && info && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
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
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                    {info.domainClassification || 'Academic'}
                  </span>
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-800">
                    Urgency: {info.urgencyLevel || 'Medium'}
                  </span>
                  {info.confidence !== undefined && (
                    <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-emerald-800">
                      Confidence: {Math.round(info.confidence * 100)}%
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={analysisSearch}
                    onChange={(e) => setAnalysisSearch(e.target.value)}
                    placeholder="Search analysis..."
                    className="rounded-lg border border-slate-300 pl-8 pr-2.5 py-1 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyAnalysis()}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAnalysis}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> Export
                </button>
                <button type="button" onClick={() => setSelectedDocId(null)}>
                  <X className="h-5 w-5 text-slate-500 hover:text-slate-800" />
                </button>
              </div>
            </div>

            {/* 1. Overview */}
            <section className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">1. Overview</h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <dt className="text-slate-500">Category</dt>
                  <dd className="font-semibold text-slate-900">{info.documentCategory || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Reference No.</dt>
                  <dd className="font-semibold text-slate-900">{info.referenceNumber || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issuing Authority</dt>
                  <dd className="font-semibold text-slate-900">{info.issuingAuthority || NOT_MENTIONED}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Issue / Effective Date</dt>
                  <dd className="font-semibold text-slate-900">
                    {info.issueDate || info.effectiveDate || NOT_MENTIONED}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Department / Institution</dt>
                  <dd className="font-semibold text-slate-900">
                    {[info.department, info.institution].filter(Boolean).join(' • ') || NOT_MENTIONED}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Target Audience</dt>
                  <dd className="font-semibold text-slate-900">{info.targetAudience || NOT_MENTIONED}</dd>
                </div>
              </dl>
            </section>

            {/* 2. Executive Summary */}
            <section className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-blue-900">2. Executive Summary</h3>
              <p className="text-slate-800 leading-relaxed">
                {info.whatDocumentSays || selectedDoc.aiSummary || NOT_MENTIONED}
              </p>
              {info.whyItMatters && (
                <p className="text-slate-700">
                  <span className="font-semibold">Why It Matters: </span>
                  {info.whyItMatters}
                </p>
              )}
            </section>

            {/* 3. Detailed Section-by-Section Analysis */}
            {info.sections && info.sections.length > 0 && (
              <section className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h3 className="font-bold uppercase tracking-wide text-slate-700">3. Detailed Analysis</h3>
                <div className="space-y-2">
                  {info.sections
                    .filter(
                      (s) =>
                        !searchLower ||
                        s.heading.toLowerCase().includes(searchLower) ||
                        s.explanation.toLowerCase().includes(searchLower)
                    )
                    .map((sec, idx) => (
                      <div key={idx} className="rounded-lg bg-slate-50 p-3">
                        <div className="flex items-center justify-between">
                          <p className="font-semibold text-slate-900">{sec.heading}</p>
                          {sec.pageReference && (
                            <span className="text-[10px] font-medium text-blue-700">
                              {sec.pageReference}
                            </span>
                          )}
                        </div>
                        <p className="text-slate-700 mt-1">{sec.explanation}</p>
                      </div>
                    ))}
                </div>
              </section>
            )}

            {/* 4. Important Dates */}
            <section className="rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">4. Important Dates</h3>
              {info.importantDates && info.importantDates.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {info.importantDates.map((d, i) => (
                    <div key={i} className="rounded-lg border border-slate-200 p-2.5">
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span>{d.label}</span>
                        <span className="text-blue-700">{d.date}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {d.category}
                        {d.pageReference ? ` • ${d.pageReference}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-600">{NOT_MENTIONED}</p>
              )}
            </section>

            {/* 5. Action Items */}
            <section className="rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                5. Action Items (Approval Required Before Saving)
              </h3>
              {editableTasks.length === 0 ? (
                <p className="text-slate-500">No actionable tasks detected.</p>
              ) : (
                <div className="space-y-2">
                  {editableTasks.map((t, idx) => {
                    const ignored = ignoredIdxs.includes(idx);
                    return (
                      <div
                        key={idx}
                        className={`rounded-lg border p-3 space-y-2 ${
                          ignored ? 'border-slate-200 bg-slate-50 opacity-50' : 'border-slate-200'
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
                                {t.sourceLocation && <span>Source: {t.sourceLocation}</span>}
                                {t.assignedTo && <span>Responsible: {t.assignedTo}</span>}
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
                  <div className="flex flex-wrap gap-2 pt-1">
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

            {/* 6 & 7. Responsibilities & Rules */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <section className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2">
                <h3 className="font-bold uppercase tracking-wide text-emerald-900">
                  6. Responsibilities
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

              <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4 space-y-2">
                <h3 className="font-bold uppercase tracking-wide text-amber-900">
                  7. Rules &amp; Mandatory Instructions
                </h3>
                {info.mandatoryInstructions?.length ? (
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {info.mandatoryInstructions.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                ) : info.importantPoints?.length ? (
                  <ul className="list-disc pl-4 space-y-1 text-slate-800">
                    {info.importantPoints.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-slate-700">{info.importantInstructions || NOT_MENTIONED}</p>
                )}
              </section>
            </div>

            {/* 8. Risks & Priorities */}
            <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-slate-700">
                8. Risks, Priorities &amp; Recommendations
              </h3>
              {info.risksAndPriorities?.length ? (
                <div className="space-y-1.5">
                  {info.risksAndPriorities.map((r, i) => (
                    <div key={i} className="rounded border border-slate-200 bg-white p-2.5">
                      <div className="flex justify-between font-semibold text-slate-900">
                        <span>{r.item}</span>
                        <span className="text-[10px] uppercase text-amber-700">
                          {r.severity} • {r.isExplicitlyStated ? 'Explicit in Doc' : 'AI Inference'}
                        </span>
                      </div>
                      {r.consequence && <p className="text-slate-600 mt-0.5">{r.consequence}</p>}
                    </div>
                  ))}
                </div>
              ) : null}
              {info.aiRecommendations?.length ? (
                <ul className="list-disc pl-4 space-y-1 text-slate-700 pt-1">
                  {info.aiRecommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-slate-600">{NOT_MENTIONED}</p>
              )}
            </section>

            {/* 9. Document Q&A */}
            <section className="rounded-xl border border-blue-200 bg-white p-4 space-y-3 text-xs">
              <h3 className="font-bold uppercase tracking-wide text-blue-900">
                9. Ask Questions About This Document
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'What is the main purpose of this circular?',
                  'What should I do next?',
                  'What is the submission deadline?',
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void handleAskDocument(q)}
                    className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-700 hover:bg-blue-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
              {selectedDoc.qaHistory && selectedDoc.qaHistory.length > 0 && (
                <div className="max-h-48 overflow-y-auto space-y-2 rounded-lg bg-slate-50 p-3">
                  {selectedDoc.qaHistory.map((qa, i) => (
                    <div key={i} className="space-y-1 border-b border-slate-200 pb-2 last:border-0">
                      <p className="font-semibold text-slate-900">Q: {qa.question}</p>
                      <p className="text-slate-700">A: {qa.answer}</p>
                      {qa.pageReferences?.length > 0 && (
                        <p className="text-[10px] text-blue-700">
                          Sources: {qa.pageReferences.join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {qaError && <p className="text-rose-700">{qaError}</p>}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAskDocument();
                }}
                className="flex gap-2"
              >
                <input
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="Ask a question grounded in this document..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={qaLoading || !qaInput.trim()}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" /> {qaLoading ? 'Asking...' : 'Ask'}
                </button>
              </form>
            </section>

            {/* 10. Original Document Text */}
            <section className="rounded-xl border border-slate-200 p-4 text-xs">
              <button
                type="button"
                onClick={() => setShowRawText((v) => !v)}
                className="flex w-full items-center justify-between font-bold uppercase tracking-wide text-slate-700"
              >
                <span>10. Original Document Text (Verification)</span>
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
