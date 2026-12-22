import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  CheckSquare,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Calendar,
  FileText,
  Mail,
  Bell,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { Department, NotificationItem, TaskAssignmentItem } from '../../types';
import {
  formatISTDate,
  formatISTDateTime,
  getISTFullDate,
  getISTGreeting,
  getRemainingDays,
} from '../../utils/date';

interface TeacherDashboardData {
  department: Department | null;
  stats: {
    totalTasks: number;
    pendingTasks: number;
    completedTasks: number;
    overdueTasks: number;
    upcomingEvents: number;
    newCirculars: number;
  };
  upcomingDeadlines: TaskAssignmentItem[];
  recentNotifications: NotificationItem[];
  todayTimetable: Array<{
    _id: string;
    startTime: string;
    endTime: string;
    classroom?: string;
    sessionType: string;
    subjectId?: { subjectCode: string; subjectName: string } | null;
    classId?: { className: string; section: string } | null;
  }>;
  upcomingEvents: Array<{
    _id: string;
    title: string;
    category: string;
    startDate: string;
    startTime?: string;
    venue?: string;
  }>;
}

export const TeacherDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery({
    queryKey: ['teacher-dashboard'],
    queryFn: async () => {
      const res = await apiClient.get<{ success: boolean; data: TeacherDashboardData }>(
        '/teacher/dashboard'
      );
      return res.data.data;
    },
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-2xl bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="rounded-2xl bg-slate-950 p-6 text-white shadow-sm">
        <p className="text-xs font-medium uppercase tracking-wider text-blue-300">
          {getISTFullDate()} • {data.department?.name || 'Department'}
        </p>
        <h1 className="mt-1.5 text-2xl font-bold">
          {getISTGreeting()}, {user?.name}!
        </h1>
        <p className="mt-1 text-sm text-slate-300">
          Here is your academic activity overview for today.
        </p>
      </div>

      {/* 6 Clickable Statistics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <StatCard
          title="Total Tasks"
          value={data.stats.totalTasks}
          icon={CheckSquare}
          accent="navy"
          onClick={() => navigate('/teacher/tasks')}
        />
        <StatCard
          title="Completed Tasks"
          value={data.stats.completedTasks}
          icon={CheckCircle2}
          accent="emerald"
          onClick={() => navigate('/teacher/tasks')}
        />
        <StatCard
          title="Pending Tasks"
          value={data.stats.pendingTasks}
          icon={Clock}
          accent="amber"
          onClick={() => navigate('/teacher/tasks')}
        />
        <StatCard
          title="Overdue Tasks"
          value={data.stats.overdueTasks}
          icon={AlertTriangle}
          accent="rose"
          onClick={() => navigate('/teacher/tasks')}
        />
        <StatCard
          title="Upcoming Events"
          value={data.stats.upcomingEvents}
          icon={Calendar}
          accent="blue"
          onClick={() => navigate('/teacher/my-calendar')}
        />
        <StatCard
          title="New Circulars"
          value={data.stats.newCirculars}
          icon={FileText}
          accent="slate"
          onClick={() => navigate('/teacher/circulars')}
        />
      </div>

      {/* Main Dashboard Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Deadlines */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Upcoming Deadlines</h2>
            <button
              type="button"
              onClick={() => navigate('/teacher/tasks')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View All Tasks
            </button>
          </div>
          {data.upcomingDeadlines.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No upcoming task deadlines.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingDeadlines.map((a) => {
                const days = getRemainingDays(a.taskId.deadline);
                return (
                  <div key={a._id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">{a.taskId.title}</p>
                      <p className="text-xs text-slate-500">
                        Due {formatISTDate(a.taskId.deadline)}
                        {days !== null &&
                          (days < 0
                            ? ` • ${Math.abs(days)}d overdue`
                            : ` • ${days}d remaining`)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge value={a.taskId.priority} />
                      <StatusBadge value={a.assignmentStatus} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Notification Center */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Bell className="h-4 w-4 text-blue-700" />
            <h2 className="text-base font-semibold text-slate-900">Notification Center</h2>
          </div>
          {data.recentNotifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              You&apos;re all caught up! No notifications.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentNotifications.map((n) => (
                <div key={n._id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900">{n.title}</p>
                    <span className="text-[11px] text-slate-400">
                      {formatISTDateTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Today's Timetable & Upcoming Events */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Today&apos;s Timetable</h2>
            <button
              type="button"
              onClick={() => navigate('/teacher/timetable')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              Open Timetable
            </button>
          </div>
          {data.todayTimetable.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No classes scheduled for today.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.todayTimetable.map((slot) => (
                <div key={slot._id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">
                      {slot.subjectId
                        ? `${slot.subjectId.subjectCode} • ${slot.subjectId.subjectName}`
                        : 'Free Period'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {slot.startTime}–{slot.endTime}
                      {slot.classId ? ` • ${slot.classId.className} (${slot.classId.section})` : ''}
                      {slot.classroom ? ` • ${slot.classroom}` : ''}
                    </p>
                  </div>
                  <StatusBadge value={slot.sessionType} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-blue-700" />
              <h2 className="text-base font-semibold text-slate-900">Upcoming Events</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/teacher/academic-calendar')}
              className="text-xs font-medium text-blue-700 hover:underline"
            >
              View Calendar
            </button>
          </div>
          {data.upcomingEvents.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              No upcoming academic events.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.upcomingEvents.map((ev) => (
                <div key={ev._id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{ev.title}</p>
                    <p className="text-xs text-slate-500">
                      {formatISTDate(ev.startDate)}
                      {ev.startTime ? ` • ${ev.startTime}` : ''}
                      {ev.venue ? ` • ${ev.venue}` : ''}
                    </p>
                  </div>
                  <StatusBadge value={ev.category} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
