import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { User } from '../../types';
import { formatISTDate } from '../../utils/date';

type Tab = 'years' | 'semesters' | 'classes' | 'subjects' | 'allocations';

export const AcademicManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>('years');
  const [error, setError] = useState<string | null>(null);

  const { data: years } = useQuery({
    queryKey: ['acad-years'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/academic-years')).data.data as Array<{
        _id: string;
        name: string;
        startDate: string;
        endDate: string;
        status: string;
      }>,
  });

  const { data: semesters } = useQuery({
    queryKey: ['acad-semesters'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/semesters')).data.data as Array<{
        _id: string;
        name: string;
        academicYearId?: { _id: string; name: string };
        startDate: string;
        endDate: string;
        status: string;
      }>,
  });

  const { data: classes } = useQuery({
    queryKey: ['acad-classes'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/classes')).data.data as Array<{
        _id: string;
        className: string;
        section: string;
        semesterId?: { _id: string; name: string };
      }>,
  });

  const { data: subjects } = useQuery({
    queryKey: ['acad-subjects'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/subjects')).data.data as Array<{
        _id: string;
        subjectCode: string;
        subjectName: string;
        semesterId?: { _id: string; name: string };
        classId?: { _id: string; className: string; section: string };
      }>,
  });

  const { data: allocations } = useQuery({
    queryKey: ['acad-allocations'],
    queryFn: async () =>
      (await apiClient.get('/department-admin/teacher-assignments')).data.data as Array<{
        _id: string;
        teacherId?: { _id: string; name: string; employeeId?: string };
        subjectId?: { _id: string; subjectCode: string; subjectName: string };
        classId?: { _id: string; className: string; section: string };
        semesterId?: { _id: string; name: string };
      }>,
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

  // Form states
  const [yearForm, setYearForm] = useState({ name: '', startDate: '', endDate: '' });
  const [semForm, setSemForm] = useState({
    name: '',
    academicYearId: '',
    startDate: '',
    endDate: '',
  });
  const [classForm, setClassForm] = useState({
    className: '',
    section: 'A',
    academicYearId: '',
    semesterId: '',
  });
  const [subForm, setSubForm] = useState({
    subjectCode: '',
    subjectName: '',
    semesterId: '',
    classId: '',
  });
  const [allocForm, setAllocForm] = useState({
    teacherId: '',
    subjectId: '',
    classId: '',
    academicYearId: '',
    semesterId: '',
  });

  const handleSubmit = async (e: React.FormEvent, endpoint: string, body: unknown, keys: string[]) => {
    e.preventDefault();
    setError(null);
    try {
      await apiClient.post(endpoint, body);
      for (const k of keys) {
        await queryClient.invalidateQueries({ queryKey: [k] });
      }
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Operation failed'
      );
    }
  };

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'years', label: 'Academic Years' },
    { id: 'semesters', label: 'Semesters' },
    { id: 'classes', label: 'Classes & Sections' },
    { id: 'subjects', label: 'Subjects' },
    { id: 'allocations', label: 'Teacher Allocations' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Academic Management</h1>
        <p className="text-sm text-slate-500">
          Configure academic years, semesters, classes, subjects, and faculty allocations.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setError(null);
            }}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              tab === t.id
                ? 'bg-slate-950 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">
          {error}
        </div>
      )}

      {tab === 'years' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) =>
              handleSubmit(e, '/department-admin/academic-years', yearForm, ['acad-years'])
            }
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900">Add Academic Year</h2>
            <input
              required
              placeholder="e.g. 2027-2028"
              value={yearForm.name}
              onChange={(e) => setYearForm({ ...yearForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={yearForm.startDate}
                onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={yearForm.endDate}
                onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" /> Create Academic Year
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {years?.map((y) => (
                  <tr key={y._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{y.name}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatISTDate(y.startDate)} – {formatISTDate(y.endDate)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={y.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'semesters' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) =>
              handleSubmit(e, '/department-admin/semesters', semForm, ['acad-semesters'])
            }
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900">Add Semester</h2>
            <input
              required
              placeholder="e.g. Odd Semester (2027-28)"
              value={semForm.name}
              onChange={(e) => setSemForm({ ...semForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              required
              value={semForm.academicYearId}
              onChange={(e) => setSemForm({ ...semForm, academicYearId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Academic Year</option>
              {years?.map((y) => (
                <option key={y._id} value={y._id}>
                  {y.name}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={semForm.startDate}
                onChange={(e) => setSemForm({ ...semForm, startDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={semForm.endDate}
                onChange={(e) => setSemForm({ ...semForm, endDate: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-2 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" /> Create Semester
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Semester</th>
                  <th className="px-4 py-3">Academic Year</th>
                  <th className="px-4 py-3">Dates</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {semesters?.map((s) => (
                  <tr key={s._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.name}</td>
                    <td className="px-4 py-3 text-slate-600">{s.academicYearId?.name || '—'}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {formatISTDate(s.startDate)} – {formatISTDate(s.endDate)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={s.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'classes' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) =>
              handleSubmit(e, '/department-admin/classes', classForm, ['acad-classes'])
            }
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900">Add Class & Section</h2>
            <input
              required
              placeholder="e.g. II Year B.Tech AI&DS"
              value={classForm.className}
              onChange={(e) => setClassForm({ ...classForm, className: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Section (e.g. A)"
              value={classForm.section}
              onChange={(e) => setClassForm({ ...classForm, section: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            <select
              required
              value={classForm.academicYearId}
              onChange={(e) => setClassForm({ ...classForm, academicYearId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              value={classForm.semesterId}
              onChange={(e) => setClassForm({ ...classForm, semesterId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Semester</option>
              {semesters?.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" /> Create Class
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3">Section</th>
                  <th className="px-4 py-3">Semester</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {classes?.map((c) => (
                  <tr key={c._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{c.className}</td>
                    <td className="px-4 py-3 text-slate-700">{c.section}</td>
                    <td className="px-4 py-3 text-slate-600">{c.semesterId?.name || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'subjects' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) =>
              handleSubmit(e, '/department-admin/subjects', subForm, ['acad-subjects'])
            }
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900">Add Subject</h2>
            <input
              required
              placeholder="Code (e.g. AD3401)"
              value={subForm.subjectCode}
              onChange={(e) => setSubForm({ ...subForm, subjectCode: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            <input
              required
              placeholder="Subject Name"
              value={subForm.subjectName}
              onChange={(e) => setSubForm({ ...subForm, subjectName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              required
              value={subForm.semesterId}
              onChange={(e) => setSubForm({ ...subForm, semesterId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Semester</option>
              {semesters?.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={subForm.classId}
              onChange={(e) => setSubForm({ ...subForm, classId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Optional Class</option>
              {classes?.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.className} - {c.section}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" /> Create Subject
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Subject Name</th>
                  <th className="px-4 py-3">Class</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subjects?.map((s) => (
                  <tr key={s._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{s.subjectCode}</td>
                    <td className="px-4 py-3 text-slate-700">{s.subjectName}</td>
                    <td className="px-4 py-3 text-slate-600">
                      {s.classId ? `${s.classId.className} (${s.classId.section})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'allocations' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={(e) =>
              handleSubmit(e, '/department-admin/teacher-assignments', allocForm, [
                'acad-allocations',
              ])
            }
            className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 h-fit"
          >
            <h2 className="font-semibold text-slate-900">Allocate Subject & Class</h2>
            <select
              required
              value={allocForm.teacherId}
              onChange={(e) => setAllocForm({ ...allocForm, teacherId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              value={allocForm.subjectId}
              onChange={(e) => setAllocForm({ ...allocForm, subjectId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Subject</option>
              {subjects?.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.subjectCode} – {s.subjectName}
                </option>
              ))}
            </select>
            <select
              required
              value={allocForm.classId}
              onChange={(e) => setAllocForm({ ...allocForm, classId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select Class & Section</option>
              {classes?.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.className} - {c.section}
                </option>
              ))}
            </select>
            <select
              required
              value={allocForm.academicYearId}
              onChange={(e) => setAllocForm({ ...allocForm, academicYearId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              value={allocForm.semesterId}
              onChange={(e) => setAllocForm({ ...allocForm, semesterId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Semester</option>
              {semesters?.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-950 py-2 text-sm font-medium text-white"
            >
              <Plus className="h-4 w-4" /> Allocate
            </button>
          </form>

          <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Subject</th>
                  <th className="px-4 py-3">Class</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allocations?.map((a) => (
                  <tr key={a._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {a.teacherId?.name || '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {a.subjectId ? `${a.subjectId.subjectCode} – ${a.subjectId.subjectName}` : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.classId ? `${a.classId.className} (${a.classId.section})` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiClient.delete(`/department-admin/teacher-assignments/${a._id}`);
                          await queryClient.invalidateQueries({ queryKey: ['acad-allocations'] });
                        }}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
