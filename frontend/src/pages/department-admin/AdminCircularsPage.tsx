import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, FileText } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatISTDate } from '../../utils/date';

interface CircularItem {
  _id: string;
  title: string;
  circularNumber?: string;
  issuingAuthority: string;
  category: string;
  receivedDate: string;
  instructions: string;
  deadlines: string[];
  status: string;
  version: number;
}

export const AdminCircularsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    title: '',
    circularNumber: '',
    issuingAuthority: 'HOD - AI & DS',
    category: 'DEPARTMENT',
    instructions: '',
    deadline: '',
    venue: '',
  });
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-circulars'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: { items: CircularItem[] } }>(
          '/department-admin/circulars'
        )
      ).data.data.items,
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/department-admin/circulars', {
        ...form,
        deadline: form.deadline || null,
      });
      setShowModal(false);
      setForm({
        title: '',
        circularNumber: '',
        issuingAuthority: 'HOD - AI & DS',
        category: 'DEPARTMENT',
        instructions: '',
        deadline: '',
        venue: '',
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-circulars'] });
      await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Department Circulars & AI</h1>
          <p className="text-sm text-slate-500">
            Publish or update department circulars. Using an existing circular number automatically
            creates a new version and updates linked tasks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Publish Circular
        </button>
      </div>

      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : !data?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No department circulars published yet.
        </div>
      ) : (
        <div className="space-y-3">
          {data.map((c) => (
            <div
              key={c._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-blue-700" />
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
              <p className="text-sm text-slate-600">{c.instructions}</p>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-900">Publish / Update Circular</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                placeholder="Circular Title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Circular Number (e.g. CIR-2027-01)"
                value={form.circularNumber}
                onChange={(e) => setForm({ ...form, circularNumber: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Issuing Authority"
                value={form.issuingAuthority}
                onChange={(e) => setForm({ ...form, issuingAuthority: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="DEPARTMENT">Department</option>
                <option value="COLLEGE">College</option>
                <option value="UNIVERSITY">University</option>
                <option value="EXAMINATION">Examination</option>
                <option value="ACADEMIC">Academic</option>
              </select>
              <input
                type="date"
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <textarea
              required
              rows={4}
              placeholder="Circular instructions..."
              value={form.instructions}
              onChange={(e) => setForm({ ...form, instructions: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving ? 'Publishing...' : 'Publish Circular'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
