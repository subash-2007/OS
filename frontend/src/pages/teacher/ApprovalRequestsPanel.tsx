import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Edit3, X, Calendar, Bell, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { formatISTDate } from '../../utils/date';

interface ApprovalItem {
  _id: string;
  sourceType: string;
  status: string;
  confidence: number;
  proposedTask: {
    title: string;
    description?: string;
    category: string;
    deadline?: string | null;
    priority: string;
    priorityScore: number;
  };
  proposedCalendarEvent?: {
    title: string;
    startDate: string;
    startTime?: string | null;
    venue?: string | null;
    isAllDay: boolean;
  } | null;
  proposedReminders: Array<{ reminderType: string; scheduledAt: string }>;
  extractedEntityId?: {
    title?: string;
    summary?: string;
    documentCategory?: string;
  } | null;
}

export const ApprovalRequestsPanel: React.FC = () => {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editPriority, setEditPriority] = useState('MEDIUM');
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data: approvals } = useQuery({
    queryKey: ['teacher-approvals-pending'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: ApprovalItem[] }>(
          '/teacher/approvals',
          { params: { status: 'PENDING' } }
        )
      ).data.data,
  });

  if (!approvals || approvals.length === 0) return null;

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['teacher-approvals-pending'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
  };

  const handleApprove = async (id: string) => {
    setBusyId(id);
    try {
      await apiClient.post(`/teacher/approvals/${id}/approve`);
      await invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleEditApprove = async (id: string) => {
    setBusyId(id);
    try {
      await apiClient.patch(`/teacher/approvals/${id}/edit`, {
        title: editTitle,
        deadline: editDeadline || null,
        priority: editPriority,
      });
      setEditingId(null);
      await invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (id: string) => {
    setBusyId(id);
    try {
      await apiClient.post(`/teacher/approvals/${id}/reject`, {
        reason: 'Rejected by faculty member',
      });
      await invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this AI approval proposal?')) return;
    setBusyId(id);
    try {
      await apiClient.delete(`/teacher/approvals/${id}`);
      await invalidateAll();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
      <div className="flex items-center gap-2 text-amber-900">
        <h2 className="text-sm font-semibold">
          AI Extractions Awaiting Your Approval ({approvals.length})
        </h2>
      </div>

      <div className="space-y-3">
        {approvals.map((item) => (
          <div
            key={item._id}
            className="rounded-lg border border-amber-200 bg-white p-4 shadow-xs space-y-2"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                    {item.sourceType}
                  </span>
                  <span className="text-xs font-medium text-slate-600">
                    Confidence: {Math.round(item.confidence * 100)}%
                  </span>
                  <span className="text-xs font-semibold text-amber-700">
                    Priority: {item.proposedTask.priority} ({item.proposedTask.priorityScore}/100)
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-semibold text-slate-900">
                  {item.proposedTask.title}
                </h3>
                {item.extractedEntityId?.summary && (
                  <p className="text-xs text-slate-600 mt-0.5">
                    {item.extractedEntityId.summary}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  disabled={busyId === item._id}
                  onClick={() => void handleApprove(item._id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" /> Approve
                </button>
                <button
                  disabled={busyId === item._id}
                  onClick={() => {
                    setEditingId(item._id);
                    setEditTitle(item.proposedTask.title);
                    setEditPriority(item.proposedTask.priority);
                    setEditDeadline(
                      item.proposedTask.deadline
                        ? item.proposedTask.deadline.slice(0, 10)
                        : ''
                    );
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  disabled={busyId === item._id}
                  onClick={() => void handleReject(item._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                >
                  <X className="h-3.5 w-3.5" /> Reject
                </button>
                <button
                  disabled={busyId === item._id}
                  onClick={() => void handleDelete(item._id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-rose-700 hover:border-rose-200"
                  title="Delete proposal"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-500 pt-1">
              {item.proposedTask.deadline && (
                <span>Deadline: {formatISTDate(item.proposedTask.deadline)}</span>
              )}
              {item.proposedCalendarEvent && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  Calendar: {item.proposedCalendarEvent.isAllDay ? 'All-day' : item.proposedCalendarEvent.startTime}
                </span>
              )}
              {item.proposedReminders.length > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Bell className="h-3.5 w-3.5" />
                  {item.proposedReminders.length} reminder(s) scheduled
                </span>
              )}
            </div>

            {editingId === item._id && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2">
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  placeholder="Task title"
                />
                <input
                  type="date"
                  value={editDeadline}
                  onChange={(e) => setEditDeadline(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <select
                  value={editPriority}
                  onChange={(e) => setEditPriority(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="CRITICAL">CRITICAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="LOW">LOW</option>
                </select>
                <button
                  onClick={() => void handleEditApprove(item._id)}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Save & Approve
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
