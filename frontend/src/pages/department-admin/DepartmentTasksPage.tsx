import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { TaskAssignmentItem, TaskItem, User } from '../../types';
import { formatISTDate, formatISTDateTime } from '../../utils/date';

export const DepartmentTasksPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('ACADEMIC_SUBMISSION');
  const [priority, setPriority] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('HIGH');
  const [deadline, setDeadline] = useState('');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: teachersData } = useQuery({
    queryKey: ['dept-teachers-all'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: User[] };
      }>('/department-admin/teachers', { params: { limit: 100, status: 'ACTIVE' } });
      return res.data.data.items;
    },
  });

  const { data: tasksData, isLoading } = useQuery({
    queryKey: ['dept-tasks'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: {
          items: Array<TaskItem & { assignments: TaskAssignmentItem[] }>;
        };
      }>('/department-admin/tasks');
      return res.data.data.items;
    },
  });

  const { data: reminderJobs } = useQuery({
    queryKey: ['dept-notification-jobs'],
    queryFn: async () =>
      (
        await apiClient.get<{
          success: boolean;
          data: Array<{
            _id: string;
            reminderType: string;
            scheduledAt: string;
            status: string;
            taskId?: { title: string } | null;
            teacherId?: { name: string; whatsappNumber?: string } | null;
          }>;
        }>('/department-admin/notification-jobs')
      ).data.data,
  });

  const toggleTeacher = (id: string) => {
    setSelectedTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTeacherIds.length === 0) {
      setError('Please select at least one teacher.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await apiClient.post('/department-admin/tasks', {
        title,
        description,
        category,
        priority,
        deadline: deadline || null,
        teacherIds: selectedTeacherIds,
      });
      setShowModal(false);
      setTitle('');
      setDescription('');
      setDeadline('');
      setSelectedTeacherIds([]);
      await queryClient.invalidateQueries({ queryKey: ['dept-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['dept-admin-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['dept-notification-jobs'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to create task'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Department Task Monitoring</h1>
          <p className="text-sm text-slate-500">
            Assign one task to multiple teachers and track each teacher&apos;s completion independently.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Assign Task
        </button>
      </div>

      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : !tasksData?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No department tasks created yet.
        </div>
      ) : (
        <div className="space-y-4">
          {tasksData.map((task) => (
            <div
              key={task._id}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-semibold text-slate-900">{task.title}</h2>
                    <StatusBadge value={task.priority} />
                    <StatusBadge value={task.overallStatus} />
                  </div>
                  {task.description && (
                    <p className="mt-1 text-sm text-slate-600">{task.description}</p>
                  )}
                  <p className="mt-1 text-xs text-slate-500">
                    Category: {task.category.replace(/_/g, ' ')} • Deadline:{' '}
                    {formatISTDate(task.deadline)}
                  </p>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Individual Teacher Progress ({task.assignments.length} assigned)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {task.assignments.map((a) => {
                    const teacher = typeof a.teacherId === 'object' ? a.teacherId : null;
                    return (
                      <div
                        key={a._id}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-medium text-slate-900 truncate">
                            {teacher?.name || 'Teacher'}
                          </p>
                          <p className="text-slate-500">{a.progressPercentage}% complete</p>
                        </div>
                        <StatusBadge value={a.assignmentStatus} />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {reminderJobs && reminderJobs.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h2 className="text-base font-semibold text-slate-900">
              Scheduled WhatsApp Deadline Reminders (5-Day / 3-Day / 1-Day)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Teacher</th>
                  <th className="px-4 py-2.5">Reminder</th>
                  <th className="px-4 py-2.5">Scheduled (IST)</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reminderJobs.slice(0, 15).map((j) => (
                  <tr key={j._id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      {j.taskId?.title || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{j.teacherId?.name || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-700">{j.reminderType}</td>
                    <td className="px-4 py-2.5 text-slate-500">
                      {formatISTDateTime(j.scheduledAt)}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusBadge value={j.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateTask}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <h2 className="text-lg font-semibold text-slate-900">Assign Department Task</h2>
            {error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</div>
            )}
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Task Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Submit Updated Course Files"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  <option value="ACADEMIC_SUBMISSION">Academic Submission</option>
                  <option value="EXAMINATION">Examination</option>
                  <option value="DOCUMENTATION">Documentation</option>
                  <option value="FACULTY_MEETING">Faculty Meeting</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'HIGH' | 'MEDIUM' | 'LOW')}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                >
                  <option value="HIGH">High</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="LOW">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Deadline</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-sm font-medium text-slate-700">
                  Select Teachers ({selectedTeacherIds.length} selected)
                </label>
                {teachersData && teachersData.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTeacherIds(
                        selectedTeacherIds.length === teachersData.length
                          ? []
                          : teachersData.map((t) => t._id)
                      )
                    }
                    className="text-xs font-medium text-blue-700 hover:underline"
                  >
                    {selectedTeacherIds.length === teachersData.length
                      ? 'Clear All'
                      : 'Select All'}
                  </button>
                )}
              </div>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                {teachersData?.map((t) => (
                  <label
                    key={t._id}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedTeacherIds.includes(t._id)}
                      onChange={() => toggleTeacher(t._id)}
                    />
                    <span className="font-medium text-slate-900">{t.name}</span>
                    <span className="text-xs text-slate-500">({t.employeeId || t.email})</span>
                  </label>
                ))}
              </div>
            </div>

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
                {saving ? 'Assigning...' : 'Assign Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
