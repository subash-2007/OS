import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Users, UserCheck, CheckSquare, Server, Activity } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatCard } from '../../components/ui/StatCard';
import { AuditLogItem } from '../../types';
import { formatISTDateTime } from '../../utils/date';

interface SuperAdminDashboardData {
  stats: {
    totalDepartments: number;
    activeDepartments: number;
    totalDepartmentAdmins: number;
    totalTeachers: number;
    activeTeachers: number;
    totalTasks: number;
  };
  systemHealth: {
    database: string;
    aiProvider: string;
    redis: string;
    uptimeSeconds: number;
  };
  recentAuditLogs: AuditLogItem[];
}

export const SuperAdminDashboard: React.FC = () => {
  const { data, isLoading } = useQuery({
    queryKey: ['super-admin-dashboard'],
    queryFn: async () => {
      const res = await apiClient.get<{ success: boolean; data: SuperAdminDashboardData }>(
        '/super-admin/dashboard'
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
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Super Admin Platform Overview</h1>
        <p className="text-sm text-slate-500">
          Centralized governance, department management, and system health monitoring.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Departments"
          value={data.stats.totalDepartments}
          subtitle={`${data.stats.activeDepartments} active`}
          icon={Building2}
          accent="navy"
        />
        <StatCard
          title="Department Admins"
          value={data.stats.totalDepartmentAdmins}
          subtitle="Authorized HODs"
          icon={UserCheck}
          accent="blue"
        />
        <StatCard
          title="Total Teachers"
          value={data.stats.totalTeachers}
          subtitle={`${data.stats.activeTeachers} active`}
          icon={Users}
          accent="emerald"
        />
        <StatCard
          title="Total Tasks"
          value={data.stats.totalTasks}
          subtitle="Across all departments"
          icon={CheckSquare}
          accent="amber"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Server className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">System Health</h2>
          </div>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">MongoDB Database</dt>
              <dd className="font-medium text-emerald-700">{data.systemHealth.database}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">AI Engine Mode</dt>
              <dd className="font-medium text-slate-900 uppercase">
                {data.systemHealth.aiProvider}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Redis / BullMQ</dt>
              <dd className="font-medium text-slate-700">{data.systemHealth.redis}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">API Uptime</dt>
              <dd className="font-medium text-slate-900">{data.systemHealth.uptimeSeconds}s</dd>
            </div>
          </dl>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="h-5 w-5 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">Recent System Activity</h2>
          </div>
          <div className="divide-y divide-slate-100">
            {data.recentAuditLogs.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No audit logs recorded yet.</p>
            ) : (
              data.recentAuditLogs.map((log) => (
                <div key={log._id} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{log.action.replace(/_/g, ' ')}</p>
                    <p className="text-xs text-slate-500">
                      {log.userId ? `${log.userId.name} (${log.userId.role})` : 'System'} •{' '}
                      {log.entityType}
                    </p>
                  </div>
                  <span className="text-xs text-slate-400 shrink-0">
                    {formatISTDateTime(log.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
