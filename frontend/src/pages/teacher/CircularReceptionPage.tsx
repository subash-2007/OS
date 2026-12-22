import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Clock, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDate } from '../../utils/date';

interface CircularItem {
  _id: string;
  title: string;
  circularNumber?: string;
  issuingAuthority: string;
  category: string;
  receivedDate: string;
  summary: string;
  instructions: string;
  deadlines: string[];
  venue?: string;
  status: string;
  version: number;
  previousVersions?: Array<{
    version: number;
    title: string;
    instructions: string;
    updatedAt: string;
  }>;
  relatedTaskIds?: Array<{ _id: string; title: string; overallStatus: string }>;
}

interface CircularDashboardResponse {
  items: CircularItem[];
  counts: {
    total: number;
    newCount: number;
    actionRequired: number;
    withDeadlines: number;
    completed: number;
    awaitingClarification: number;
  };
}

export const CircularReceptionPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState<CircularItem | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['teacher-circulars', statusFilter],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: CircularDashboardResponse }>(
          '/teacher/circulars',
          { params: { status: statusFilter || undefined } }
        )
      ).data.data,
  });

  const handleStatusChange = async (id: string, status: string) => {
    await apiClient.patch(`/teacher/circulars/${id}/status`, { status });
    setSelected(null);
    await queryClient.invalidateQueries({ queryKey: ['teacher-circulars'] });
    await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Daily Circular Reception</h1>
        <p className="text-sm text-slate-500">
          AI-analyzed department, college, and university circulars with version tracking.
        </p>
      </div>

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <StatCard title="Total Circulars" value={data.counts.total} icon={FileText} accent="navy" />
          <StatCard title="New" value={data.counts.newCount} icon={FileText} accent="blue" />
          <StatCard
            title="Action Required"
            value={data.counts.actionRequired}
            icon={Clock}
            accent="amber"
          />
          <StatCard
            title="With Deadlines"
            value={data.counts.withDeadlines}
            icon={AlertCircle}
            accent="rose"
          />
          <StatCard
            title="Completed"
            value={data.counts.completed}
            icon={CheckCircle2}
            accent="emerald"
          />
        </div>
      )}

      <div className="flex justify-end">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="NEW">New</option>
          <option value="ACTION_REQUIRED">Action Required</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="AWAITING_CLARIFICATION">Awaiting Clarification</option>
          <option value="ARCHIVED">Archived</option>
        </select>
      </div>

      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : !data?.items.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No circulars received yet.
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((c) => (
            <button
              key={c._id}
              type="button"
              onClick={() => setSelected(c)}
              className="w-full text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-blue-300 transition-all space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-slate-900">{c.title}</h2>
                  {c.circularNumber && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-mono text-slate-600">
                      {c.circularNumber}
                    </span>
                  )}
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                    v{c.version}
                  </span>
                  <StatusBadge value={c.status} />
                </div>
                <span className="text-xs text-slate-400">{formatISTDate(c.receivedDate)}</span>
              </div>
              <p className="text-xs text-slate-500">
                Issuing Authority: {c.issuingAuthority} • Category: {c.category}
                {c.deadlines?.length > 0 && ` • Deadline: ${formatISTDate(c.deadlines[0])}`}
              </p>
              <p className="text-sm text-slate-700 line-clamp-2">{c.summary || c.instructions}</p>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <StatusBadge value={selected.status} />
                  <span className="text-xs font-medium text-slate-500">Version {selected.version}</span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900">{selected.title}</h2>
                <p className="text-xs text-slate-500">
                  {selected.issuingAuthority} • {selected.circularNumber || 'No Ref #'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-wrap">
              {selected.instructions}
            </div>

            {selected.previousVersions && selected.previousVersions.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase text-slate-500 mb-2">
                  Previous Versions
                </p>
                <div className="space-y-1.5 text-xs text-slate-600">
                  {selected.previousVersions.map((pv) => (
                    <div key={pv.version} className="rounded bg-slate-50 px-3 py-2">
                      <strong>v{pv.version}</strong> ({formatISTDate(pv.updatedAt)}): {pv.title}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => handleStatusChange(selected._id, 'IN_PROGRESS')}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800"
              >
                Mark In Progress
              </button>
              <button
                type="button"
                onClick={() => handleStatusChange(selected._id, 'COMPLETED')}
                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white"
              >
                Mark Completed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
