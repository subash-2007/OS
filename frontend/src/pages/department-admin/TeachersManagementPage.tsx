import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Edit2, Power } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { User } from '../../types';

export const TeachersManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<User | null>(null);
  const [tempPasswordInfo, setTempPasswordInfo] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    employeeId: '',
    designation: 'Assistant Professor',
    subjectsText: '',
    phoneNumber: '',
    whatsappNumber: '',
    whatsappConsent: false,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['dept-teachers', search, statusFilter, page],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          items: User[];
          pagination: { page: number; totalPages: number; total: number };
        };
      }>('/department-admin/teachers', {
        params: {
          page,
          limit: 15,
          search: search || undefined,
          status: statusFilter || undefined,
        },
      });
      return res.data.data;
    },
  });

  const openCreateModal = () => {
    setEditingTeacher(null);
    setForm({
      name: '',
      email: '',
      employeeId: '',
      designation: 'Assistant Professor',
      subjectsText: '',
      phoneNumber: '',
      whatsappNumber: '',
      whatsappConsent: false,
    });
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (t: User) => {
    setEditingTeacher(t);
    setForm({
      name: t.name,
      email: t.email,
      employeeId: t.employeeId || '',
      designation: t.designation || 'Assistant Professor',
      subjectsText: (t.subjects || []).join(', '),
      phoneNumber: t.phoneNumber || '',
      whatsappNumber: t.whatsappNumber || '',
      whatsappConsent: t.whatsappConsent,
    });
    setFormError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const subjects = form.subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingTeacher) {
        await apiClient.patch(`/department-admin/teachers/${editingTeacher._id}`, {
          name: form.name,
          employeeId: form.employeeId,
          designation: form.designation,
          subjects,
          phoneNumber: form.phoneNumber,
          whatsappNumber: form.whatsappNumber || form.phoneNumber,
          whatsappConsent: form.whatsappConsent,
        });
      } else {
        const res = await apiClient.post<{
          success: boolean;
          data: { teacher: User; temporaryPassword?: string };
        }>('/department-admin/teachers', {
          name: form.name,
          email: form.email,
          employeeId: form.employeeId,
          designation: form.designation,
          subjects,
          phoneNumber: form.phoneNumber,
          whatsappNumber: form.whatsappNumber || form.phoneNumber,
          whatsappConsent: form.whatsappConsent,
        });
        if (res.data.data.temporaryPassword) {
          setTempPasswordInfo({
            email: res.data.data.teacher.email,
            password: res.data.data.temporaryPassword,
          });
        }
      }
      setShowModal(false);
      await queryClient.invalidateQueries({ queryKey: ['dept-teachers'] });
      await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
    } catch (err: unknown) {
      setFormError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to save teacher'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (t: User) => {
    const nextStatus = t.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    await apiClient.patch(`/department-admin/teachers/${t._id}`, { status: nextStatus });
    await queryClient.invalidateQueries({ queryKey: ['dept-teachers'] });
    await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Teacher Management</h1>
          <p className="text-sm text-slate-500">
            Add, edit, and manage faculty accounts within your department.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Add Teacher
        </button>
      </div>

      {tempPasswordInfo && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-center justify-between">
          <div>
            <p className="font-semibold">Teacher account created: {tempPasswordInfo.email}</p>
            <p className="mt-0.5">
              One-time initial password:{' '}
              <code className="rounded bg-white px-2 py-0.5 font-mono font-semibold">
                {tempPasswordInfo.password}
              </code>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setTempPasswordInfo(null)}
            className="text-xs font-medium underline"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-60">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, or employee ID..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Status</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Faculty</th>
                <th className="px-4 py-3">Employee ID</th>
                <th className="px-4 py-3">Subjects</th>
                <th className="px-4 py-3">WhatsApp</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Loading teachers...
                  </td>
                </tr>
              ) : !data?.items.length ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No teachers found in your department.
                  </td>
                </tr>
              ) : (
                data.items.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">{t.name}</p>
                      <p className="text-xs text-slate-500">
                        {t.email} • {t.designation || 'Faculty'}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{t.employeeId || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 max-w-48 truncate">
                      {t.subjects?.length ? t.subjects.join(', ') : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {t.whatsappNumber || '—'}{' '}
                      {t.whatsappConsent ? (
                        <span className="text-emerald-600 font-medium">(Opted-in)</span>
                      ) : (
                        <span className="text-slate-400">(No consent)</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={t.status} />
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Edit2 className="h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(t)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <Power className="h-3.5 w-3.5" />
                        {t.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {data && data.pagination.totalPages > 1 && (
        <div className="flex justify-end gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
          >
            Previous
          </button>
          <span className="px-3 py-1.5 text-sm text-slate-600">
            Page {data.pagination.page} of {data.pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-lg font-semibold text-slate-900">
              {editingTeacher ? 'Edit Teacher Profile' : 'Add New Teacher'}
            </h2>
            {formError && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  disabled={Boolean(editingTeacher)}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Employee ID
                </label>
                <input
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  placeholder="e.g. FAC-AIDS-106"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Designation
                </label>
                <input
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  value={form.whatsappNumber}
                  onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Subjects (comma-separated)
              </label>
              <input
                value={form.subjectsText}
                onChange={(e) => setForm({ ...form, subjectsText: e.target.value })}
                placeholder="e.g. Machine Learning, Data Mining"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.whatsappConsent}
                onChange={(e) => setForm({ ...form, whatsappConsent: e.target.checked })}
              />
              WhatsApp Notification Consent Verified
            </label>

            <div className="flex justify-end gap-2 pt-2">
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
                {saving ? 'Saving...' : editingTeacher ? 'Save Changes' : 'Create Teacher'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
