import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Clock, Search, MessageSquare, Plus, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ApprovalRequestsPanel } from './ApprovalRequestsPanel';
import { AssignmentStatus, TaskAssignmentItem } from '../../types';
import { formatISTDate, getRemainingDays } from '../../utils/date';

const VIEWS = [
  { id: 'ALL', label: 'All Tasks' },
  { id: 'TODAY', label: 'Today' },
  { id: 'UPCOMING', label: 'Upcoming' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'OVERDUE', label: 'Overdue' },
  { id: 'HIGH_PRIORITY', label: 'High Priority' },
] as const;

export const TeacherTasksPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [view, setView] = useState<string>('ALL');
  const [category, setCategory] = useState('');
  const [priority, setPriority] = useState('');
  const [sourceType, setSourceType] = useState('');
  const [search, setSearch] = useState('');

  const [selected, setSelected] = useState<TaskAssignmentItem | null>(null);
  const [remarks, setRemarks] = useState('');
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<AssignmentStatus>('PENDING');
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newCategory, setNewCategory] = useState('OTHER');
  const [newPriority, setNewPriority] = useState<'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM');
  const [newDeadline, setNewDeadline] = useState('');
  const [creating, setCreating] = useState(false);

  const { data: assignments, isLoading } = useQuery({
    queryKey: ['teacher-tasks', view, category, priority, sourceType, search],
    queryFn: async () => {
      const res = await apiClient.get<{ success: boolean; data: TaskAssignmentItem[] }>(
        '/teacher/tasks',
        {
          params: {
            view: view === 'ALL' ? undefined : view,
            category: category || undefined,
            priority: priority || undefined,
            sourceType: sourceType || undefined,
            search: search || undefined,
          },
        }
      );
      return res.data.data;
    },
  });

  const openDetailModal = (item: TaskAssignmentItem) => {
    setSelected(item);
    setRemarks(item.remarks || '');
    setProgress(item.progressPercentage);
    setStatus(item.assignmentStatus);
  };

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      await apiClient.patch(`/teacher/tasks/${selected._id}`, {
        assignmentStatus: status,
        progressPercentage: status === 'COMPLETED' ? 100 : progress,
        remarks,
      });
      setSelected(null);
      await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
    } finally {
      setSaving(false);
    }
  };

  const quickUpdate = async (
    assignmentId: string,
    nextStatus: AssignmentStatus,
    nextProgress: number
  ) => {
    setSaving(true);
    try {
      await apiClient.patch(`/teacher/tasks/${assignmentId}`, {
        assignmentStatus: nextStatus,
        progressPercentage: nextProgress,
      });
      await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await apiClient.post('/teacher/tasks', {
        title: newTitle.trim(),
        description: newDescription.trim() || undefined,
        category: newCategory,
        priority: newPriority,
        deadline: newDeadline || null,
      });
      setCreateOpen(false);
      setNewTitle('');
      setNewDescription('');
      setNewCategory('OTHER');
      setNewPriority('MEDIUM');
      setNewDeadline('');
      await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Task Schedule</h1>
          <p className="text-sm text-slate-500">
            Centralized academic tasks with independent completion tracking and source links.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          <Plus className="h-4 w-4" /> Add Task
        </button>
      </div>

      <ApprovalRequestsPanel />

      {/* View Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              view === v.id
                ? 'bg-slate-950 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          <option value="ACADEMIC_SUBMISSION">Academic Submission</option>
          <option value="EXAMINATION">Examination</option>
          <option value="DOCUMENTATION">Documentation</option>
          <option value="FACULTY_MEETING">Faculty Meeting</option>
          <option value="OTHER">Other</option>
        </select>
        <select
          value={priority}
          onChange={(e) => setPriority(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Priorities</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>
        <select
          value={sourceType}
          onChange={(e) => setSourceType(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Sources</option>
          <option value="MANUAL">Department Admin</option>
          <option value="EMAIL">Email</option>
          <option value="CIRCULAR">Circular</option>
          <option value="DOCUMENT">Document</option>
        </select>
      </div>

      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : !assignments?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No tasks match the current view and filters.
        </div>
      ) : (
        <div className="space-y-3">
          {assignments.map((a) => {
            const days = getRemainingDays(a.taskId.deadline);
            return (
              <div
                key={a._id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{a.taskId.title}</h2>
                    <StatusBadge value={a.taskId.priority} />
                    <StatusBadge value={a.assignmentStatus} />
                  </div>
                  {a.taskId.description && (
                    <p className="text-sm text-slate-600">{a.taskId.description}</p>
                  )}
                  <p className="text-xs text-slate-500">
                    Source: {a.taskId.sourceType} • Category:{' '}
                    {a.taskId.category.replace(/_/g, ' ')} • Deadline:{' '}
                    {formatISTDate(a.taskId.deadline)}
                    {days !== null && a.assignmentStatus !== 'COMPLETED' && (
                      <span className={days < 0 ? ' text-rose-600 font-medium' : ''}>
                        {days < 0 ? ` (${Math.abs(days)}d overdue)` : ` (${days}d left)`}
                      </span>
                    )}
                  </p>
                  {a.remarks && (
                    <p className="text-xs text-slate-600 italic">Remarks: {a.remarks}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openDetailModal(a)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <MessageSquare className="h-3.5 w-3.5" /> Update / Remarks
                  </button>
                  {a.assignmentStatus !== 'IN_PROGRESS' && a.assignmentStatus !== 'COMPLETED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => quickUpdate(a._id, 'IN_PROGRESS', 50)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100"
                    >
                      <Clock className="h-3.5 w-3.5" /> In Progress
                    </button>
                  )}
                  {a.assignmentStatus !== 'COMPLETED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => quickUpdate(a._id, 'COMPLETED', 100)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSaveUpdate}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <h2 className="text-lg font-semibold text-slate-900">{selected.taskId.title}</h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AssignmentStatus)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
                <option value="AWAITING_CLARIFICATION">Awaiting Clarification</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Progress ({status === 'COMPLETED' ? 100 : progress}%)
              </label>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={status === 'COMPLETED'}
                value={status === 'COMPLETED' ? 100 : progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="w-full"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Completion Remarks
              </label>
              <textarea
                rows={3}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Add notes or submission details..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Update'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Task Creation Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={handleCreateTask}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Add New Task</h2>
              <button type="button" onClick={() => setCreateOpen(false)}>
                <X className="h-4 w-4 text-slate-500" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
              <input
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="e.g., Prepare Internal Assessment Question Paper"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Description (optional)
              </label>
              <textarea
                rows={3}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Task details or instructions..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value="ACADEMIC_SUBMISSION">Academic Submission</option>
                  <option value="EXAMINATION">Examination</option>
                  <option value="DEPARTMENT_MEETING">Department Meeting</option>
                  <option value="FACULTY_MEETING">Faculty Meeting</option>
                  <option value="DOCUMENTATION">Documentation</option>
                  <option value="EVENT_COORDINATION">Event Coordination</option>
                  <option value="ACADEMIC_REVIEW">Academic Review</option>
                  <option value="ADMINISTRATIVE_ACTIVITY">Administrative Activity</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={newPriority}
                  onChange={(e) =>
                    setNewPriority(e.target.value as 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW')
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value="CRITICAL">Critical</option>
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deadline (optional)
              </label>
              <input
                type="date"
                value={newDeadline}
                onChange={(e) => setNewDeadline(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {creating ? 'Creating...' : 'Create Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
