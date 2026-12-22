import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, AlertCircle } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { User } from '../../types';

const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'] as const;

interface TimetableSlot {
  _id: string;
  teacherId: { _id: string; name: string };
  subjectId?: { _id: string; subjectCode: string; subjectName: string } | null;
  classId?: { _id: string; className: string; section: string } | null;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  classroom?: string;
  sessionType: string;
}

export const AdminTimetablePage: React.FC = () => {
  const queryClient = useQueryClient();
  const [selectedTeacherId, setSelectedTeacherId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    teacherId: '',
    subjectId: '',
    classId: '',
    academicYearId: '',
    semesterId: '',
    dayOfWeek: 'MONDAY',
    startTime: '09:00',
    endTime: '09:50',
    classroom: '',
    sessionType: 'REGULAR',
  });

  const { data: teachers } = useQuery({
    queryKey: ['dept-teachers-all'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: { items: User[] } }>(
          '/department-admin/teachers',
          { params: { limit: 100, status: 'ACTIVE' } }
        )
      ).data.data.items,
  });

  const { data: years } = useQuery({
    queryKey: ['acad-years'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/academic-years')).data.data as Array<{
        _id: string;
        name: string;
      }>,
  });

  const { data: semesters } = useQuery({
    queryKey: ['acad-semesters'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/semesters')).data.data as Array<{
        _id: string;
        name: string;
      }>,
  });

  const { data: classes } = useQuery({
    queryKey: ['acad-classes'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/classes')).data.data as Array<{
        _id: string;
        className: string;
        section: string;
      }>,
  });

  const { data: subjects } = useQuery({
    queryKey: ['acad-subjects'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/subjects')).data.data as Array<{
        _id: string;
        subjectCode: string;
        subjectName: string;
      }>,
  });

  const { data: slots } = useQuery({
    queryKey: ['dept-timetables', selectedTeacherId],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: TimetableSlot[] }>(
          '/department-admin/timetables',
          { params: { teacherId: selectedTeacherId || undefined } }
        )
      ).data.data,
  });

  const handleCreateSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.post('/department-admin/timetables', form);
      setShowModal(false);
      await queryClient.invalidateQueries({ queryKey: ['dept-timetables'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to publish timetable slot'
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Timetable Management</h1>
          <p className="text-sm text-slate-500">
            Publish teacher schedules with automatic overlap & conflict prevention.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setShowModal(true);
          }}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          <Plus className="h-4 w-4" /> Add Timetable Slot
        </button>
      </div>

      <div className="flex items-center gap-3">
        <select
          value={selectedTeacherId}
          onChange={(e) => setSelectedTeacherId(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm min-w-64"
        >
          <option value="">All Teachers</option>
          {teachers?.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name} ({t.employeeId || t.email})
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {DAYS.map((day) => {
          const daySlots = slots?.filter((s) => s.dayOfWeek === day) || [];
          return (
            <div key={day} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-100 pb-2 mb-3">
                {day}
              </h2>
              {daySlots.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No scheduled sessions</p>
              ) : (
                <div className="space-y-2.5">
                  {daySlots.map((slot) => (
                    <div
                      key={slot._id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          {slot.startTime} – {slot.endTime}
                        </span>
                        <div className="flex items-center gap-1">
                          <StatusBadge value={slot.sessionType} />
                          <button
                            type="button"
                            onClick={async () => {
                              await apiClient.delete(`/department-admin/timetables/${slot._id}`);
                              await queryClient.invalidateQueries({ queryKey: ['dept-timetables'] });
                            }}
                            className="rounded p-1 text-rose-600 hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="font-medium text-blue-900">
                        {slot.subjectId
                          ? `${slot.subjectId.subjectCode} • ${slot.subjectId.subjectName}`
                          : 'Free Period'}
                      </p>
                      <p className="text-slate-600">
                        {slot.teacherId?.name}
                        {slot.classId ? ` • ${slot.classId.className} (${slot.classId.section})` : ''}
                        {slot.classroom ? ` • ${slot.classroom}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={handleCreateSlot}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <h2 className="text-lg font-semibold text-slate-900">Publish Timetable Slot</h2>
            {error && (
              <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 border border-rose-200">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                required
                value={form.teacherId}
                onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Teacher</option>
                {teachers?.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={form.dayOfWeek}
                onChange={(e) => setForm({ ...form, dayOfWeek: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {DAYS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                required
                value={form.academicYearId}
                onChange={(e) => setForm({ ...form, academicYearId: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Academic Year</option>
                {years?.map((y) => (
                  <option key={y._id} value={y._id}>
                    {y.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={form.semesterId}
                onChange={(e) => setForm({ ...form, semesterId: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Semester</option>
                {semesters?.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={form.subjectId}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Subject (optional for Free)</option>
                {subjects?.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.subjectCode} – {s.subjectName}
                  </option>
                ))}
              </select>
              <select
                value={form.classId}
                onChange={(e) => setForm({ ...form, classId: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Class (optional)</option>
                {classes?.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.className} - {c.section}
                  </option>
                ))}
              </select>
              <input
                type="time"
                required
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="time"
                required
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Classroom (e.g. Room 301)"
                value={form.classroom}
                onChange={(e) => setForm({ ...form, classroom: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={form.sessionType}
                onChange={(e) => setForm({ ...form, sessionType: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="REGULAR">Regular Class</option>
                <option value="SUBSTITUTION">Substitution</option>
                <option value="FREE">Free Period</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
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
                className="rounded-lg bg-slate-950 px-4 py-2 text-sm font-medium text-white"
              >
                Publish Slot
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
