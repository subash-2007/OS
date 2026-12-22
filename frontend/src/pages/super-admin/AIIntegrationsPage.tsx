import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Cpu, CheckCircle2, AlertCircle } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDateTime } from '../../utils/date';

interface AIConfigResponse {
  config: {
    aiProvider: string;
    highConfidenceThreshold: number;
    mediumConfidenceThreshold: number;
  };
  integrations: {
    llm: { provider: string; configured: boolean };
    gmail: { configured: boolean };
    outlook: { configured: boolean };
    whatsapp: { configured: boolean };
    redis: { configured: boolean };
  };
}

interface AILogItem {
  _id: string;
  sourceType: string;
  modelProvider: string;
  processingStatus: string;
  confidenceScore: number;
  processingDurationMs: number;
  createdAt: string;
  teacherId?: { name: string; email: string } | null;
  departmentId?: { code: string } | null;
  extractedData?: { title?: string; category?: string } | null;
}

export const AIIntegrationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [highThreshold, setHighThreshold] = useState(0.85);
  const [medThreshold, setMedThreshold] = useState(0.65);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data: configData } = useQuery({
    queryKey: ['super-admin-ai-config'],
    queryFn: async () =>
      (await apiClient.get<{ success: boolean; data: AIConfigResponse }>('/super-admin/ai-config'))
        .data.data,
  });

  const { data: logsData } = useQuery({
    queryKey: ['super-admin-ai-logs'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: { items: AILogItem[] } }>(
          '/super-admin/ai-logs'
        )
      ).data.data.items,
  });

  useEffect(() => {
    if (configData) {
      setHighThreshold(configData.config.highConfidenceThreshold);
      setMedThreshold(configData.config.mediumConfidenceThreshold);
    }
  }, [configData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await apiClient.patch('/super-admin/ai-config', {
      highConfidenceThreshold: highThreshold,
      mediumConfidenceThreshold: medThreshold,
    });
    setSavedMsg('AI confidence thresholds updated.');
    await queryClient.invalidateQueries({ queryKey: ['super-admin-ai-config'] });
  };

  const renderStatusPill = (configured: boolean) =>
    configured ? (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
        <CheckCircle2 className="h-3.5 w-3.5" /> Configured
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700">
        <AlertCircle className="h-3.5 w-3.5" /> Not Configured
      </span>
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI & Integration Configuration</h1>
        <p className="text-sm text-slate-500">
          Manage central AI confidence thresholds, inspect external integration readiness, and
          monitor AI extraction logs.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">AI Confidence Rules</h2>
          </div>

          {savedMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
              {savedMsg}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              High Confidence Threshold ({Math.round(highThreshold * 100)}%) — Auto-create active
              tasks
            </label>
            <input
              type="range"
              min={0.6}
              max={0.99}
              step={0.01}
              value={highThreshold}
              onChange={(e) => setHighThreshold(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Medium Confidence Threshold ({Math.round(medThreshold * 100)}%) — Flag provisional
              review
            </label>
            <input
              type="range"
              min={0.3}
              max={0.9}
              step={0.01}
              value={medThreshold}
              onChange={(e) => setMedThreshold(Number(e.target.value))}
              className="w-full"
            />
          </div>

          <button
            type="submit"
            className="rounded-lg bg-slate-950 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Save Thresholds
          </button>
        </form>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-base font-semibold text-slate-900">External Integrations Status</h2>
          {configData && (
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">LLM Provider ({configData.integrations.llm.provider})</dt>
                <dd>{renderStatusPill(configData.integrations.llm.configured)}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Gmail OAuth 2.0</dt>
                <dd>{renderStatusPill(configData.integrations.gmail.configured)}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">WhatsApp Business Cloud API</dt>
                <dd>{renderStatusPill(configData.integrations.whatsapp.configured)}</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <dt className="text-slate-600">Redis / BullMQ Queue</dt>
                <dd>{renderStatusPill(configData.integrations.redis.configured)}</dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-base font-semibold text-slate-900">Central AI Processing Logs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Extracted Title</th>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Confidence</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {!logsData?.length ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No AI processing logs yet.
                  </td>
                </tr>
              ) : (
                logsData.map((log) => (
                  <tr key={log._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{log.sourceType}</td>
                    <td className="px-4 py-3 text-slate-700 max-w-64 truncate">
                      {log.extractedData?.title || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {log.teacherId?.name || '—'} ({log.departmentId?.code || '—'})
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{log.modelProvider}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {Math.round(log.confidenceScore * 100)}% ({log.processingDurationMs}ms)
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={log.processingStatus} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatISTDateTime(log.createdAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
