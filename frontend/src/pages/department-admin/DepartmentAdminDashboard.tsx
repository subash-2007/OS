import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  UserCheck,
  CheckSquare,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calendar,
  FileText,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Department, TaskAssignmentItem, TaskItem } from '../../types';
import { formatISTDate } from '../../utils/date';

interface DeptDashboardData {
  department: Department | null;
  stats: {
    totalTeachers: number;
    activeTeachers: number;
    totalTasks: number;
    pendingTasks: number;
    completedTasks: number;
    overdueTasks: number;
    upcomingEvents: number;
    totalCirculars: number;
  };
  recentTasks: Array<
    TaskItem & {
      totalAssigned: number;
      completedCount: number;
      assignments: TaskAssignmentItem[];
    }
  >;
}

export const DepartmentAdminDashboard: React.FC = () => {
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['dept-admin-dashboard'],
    queryFn: async () => {
      const res = await apiClient.get<{ success: boolean; data: DeptDashboardData }>(
        '/department-admin/dashboard'
      );
      return res.data.data;
    },
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 rounded-lg bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {data.department?.name || 'Department'} Dashboard
          </h1>
          <p className="text-sm text-slate-500">
            Department Code: {data.department?.code || '—'} • Faculty & Workflow Monitoring
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => navigate('/department-admin/teachers')}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Manage Teachers
          </button>
          <button
            type="button"
            onClick={() => navigate('/department-admin/tasks')}
            className="rounded-lg bg-slate-950 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Assign Task
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Teachers"
          value={data.stats.totalTeachers}
          subtitle={`${data.stats.activeTeachers} active`}
          icon={Users}
          accent="navy"
          onClick={() => navigate('/department-admin/teachers')}
        />
        <StatCard
          title="Active Teachers"
          value={data.stats.activeTeachers}
          icon={UserCheck}
          accent="blue"
          onClick={() => navigate('/department-admin/teachers')}
        />
        <StatCard
          title="Total Dept Tasks"
          value={data.stats.totalTasks}
          icon={CheckSquare}
          accent="slate"
          onClick={() => navigate('/department-admin/tasks')}
        />
        <StatCard
          title="Pending Tasks"
          value={data.stats.pendingTasks}
          icon={Clock}
          accent="amber"
          onClick={() => navigate('/department-admin/tasks')}
        />
        <StatCard
          title="Completed Tasks"
          value={data.stats.completedTasks}
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => navigate('/department-admin/tasks')}
        />
        <StatCard
          title="Overdue Tasks"
          value={data.stats.overdueTasks}
          icon={AlertTriangle}
          accent="rose"
          onClick={() => navigate('/department-admin/tasks')}
        />
        <StatCard
          title="Upcoming Events"
          value={data.stats.upcomingEvents}
          icon={Calendar}
          accent="blue"
        />
        <StatCard
          title="Total Circulars"
          value={data.stats.totalCirculars}
          icon={FileText}
          accent="slate"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-900">
            Recent Department Tasks & Multi-Teacher Progress
          </h2>
          <button
            type="button"
            onClick={() => navigate('/department-admin/tasks')}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            View All
          </button>
        </div>

        {data.recentTasks.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            No tasks assigned in this department yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.recentTasks.map((task) => {
              const pct =
                task.totalAssigned > 0
                  ? Math.round((task.completedCount / task.totalAssigned) * 100)
                  : 0;
              return (
                <div key={task._id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-900 truncate">{task.title}</p>
                      <StatusBadge value={task.priority} />
                      <StatusBadge value={task.overallStatus} />
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Deadline: {formatISTDate(task.deadline)} • {task.completedCount} of{' '}
                      {task.totalAssigned} teachers completed
                    </p>
                  </div>
                  <div className="w-36">
                    <div className="flex justify-between text-xs text-slate-600 mb-1">
                      <span>Completion</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
