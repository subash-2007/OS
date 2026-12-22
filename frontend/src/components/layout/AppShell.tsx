import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Calendar,
  Clock,
  CheckSquare,
  CalendarDays,
  Mail,
  FileText,
  FileSearch,
  Users,
  Building2,
  ShieldCheck,
  Activity,
  Settings,
  Bell,
  Search,
  ChevronLeft,
  ChevronRight,
  LogOut,
  User as UserIcon,
  Menu,
  GraduationCap,
  Bot,
} from 'lucide-react';
import { apiClient } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { NotificationItem, UserRole } from '../../types';
import { formatISTDateTime, getISTFullDate } from '../../utils/date';
import { ProfileModal } from '../../pages/auth/ProfileModal';

interface NavItem {
  label: string;
  to: string;
  icon: React.FC<{ className?: string }>;
}

const TEACHER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/teacher', icon: LayoutDashboard },
  { label: 'Overall Academic Calendar', to: '/teacher/academic-calendar', icon: Calendar },
  { label: 'My Personal Timetable', to: '/teacher/timetable', icon: Clock },
  { label: 'Task Schedule', to: '/teacher/tasks', icon: CheckSquare },
  { label: 'My Calendar', to: '/teacher/my-calendar', icon: CalendarDays },
  { label: 'Email Integration', to: '/teacher/email', icon: Mail },
  { label: 'Daily Circular Reception', to: '/teacher/circulars', icon: FileText },
  { label: 'Document Intelligence', to: '/teacher/documents', icon: FileSearch },
  { label: 'AI Assistant', to: '/teacher/assistant', icon: Bot },
];

const DEPT_ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/department-admin', icon: LayoutDashboard },
  { label: 'Teacher Management', to: '/department-admin/teachers', icon: Users },
  { label: 'Task Monitoring', to: '/department-admin/tasks', icon: CheckSquare },
  { label: 'Academic Management', to: '/department-admin/academics', icon: GraduationCap },
  { label: 'Academic Calendar', to: '/department-admin/calendar', icon: Calendar },
  { label: 'Timetable Management', to: '/department-admin/timetable', icon: Clock },
  { label: 'Circulars & AI', to: '/department-admin/circulars', icon: FileText },
];

const SUPER_ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/super-admin', icon: LayoutDashboard },
  { label: 'Departments', to: '/super-admin/departments', icon: Building2 },
  { label: 'User Management', to: '/super-admin/users', icon: Users },
  { label: 'AI & Integrations', to: '/super-admin/integrations', icon: Settings },
  { label: 'Activity Logs', to: '/super-admin/audit-logs', icon: Activity },
];

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  TEACHER: TEACHER_NAV,
  DEPARTMENT_ADMIN: DEPT_ADMIN_NAV,
  SUPER_ADMIN: SUPER_ADMIN_NAV,
};

export const AppShell: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 && window.innerWidth < 1024 : false
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && window.innerWidth < 1024) {
        setCollapsed(true);
      } else if (window.innerWidth >= 1024) {
        setCollapsed(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: async () => {
      const res = await apiClient.get<{
        success: boolean;
        data: { items: NotificationItem[]; unreadCount: number };
      }>('/notifications');
      return res.data.data;
    },
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  if (!user) return null;

  const navItems = NAV_BY_ROLE[user.role];
  const unreadCount = notifData?.unreadCount ?? 0;

  const handleMarkAllRead = async () => {
    await apiClient.patch('/notifications/read-all');
    await queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const roleLabel =
    user.role === 'SUPER_ADMIN'
      ? 'Super Admin'
      : user.role === 'DEPARTMENT_ADMIN'
        ? 'Department Admin'
        : 'Faculty Member';

  return (
    <div className="min-h-screen bg-slate-100/70 text-slate-900">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[2px] md:hidden transition-opacity"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Fixed Floating Sidebar */}
      <aside
        className={`fixed top-4 left-4 bottom-4 z-40 flex flex-col bg-[#080C1B] text-slate-100 rounded-[22px] border border-white/[0.08] shadow-[0_20px_50px_-12px_rgba(8,12,27,0.45)] transition-all duration-300 ease-in-out ${
          collapsed ? 'w-[76px]' : 'w-[270px]'
        } ${
          mobileOpen
            ? 'translate-x-0 opacity-100'
            : '-translate-x-[calc(100%+2rem)] opacity-0 md:translate-x-0 md:opacity-100'
        }`}
      >
        {/* Brand Section */}
        <div
          className={`shrink-0 flex items-center border-b border-white/[0.08] transition-all duration-300 ${
            collapsed ? 'flex-col gap-2 px-2 py-4' : 'justify-between px-4 py-4'
          }`}
        >
          <div className={`flex items-center gap-3 overflow-hidden ${collapsed ? 'justify-center' : ''}`}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#465CF5] text-white font-bold shadow-[0_4px_14px_rgba(70,92,245,0.4)]">
              F
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-sm font-semibold tracking-tight text-white">FacultyOS</p>
                <p className="text-[11px] text-slate-400 truncate">{roleLabel}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden md:inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isIndex =
              item.to === '/teacher' ||
              item.to === '/department-admin' ||
              item.to === '/super-admin';
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={isIndex}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `group relative flex items-center rounded-[13px] text-[13.5px] font-medium transition-all duration-200 ${
                    collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    isActive
                      ? 'bg-[#465CF5] text-white shadow-[0_8px_20px_-4px_rgba(70,92,245,0.45)]'
                      : 'text-slate-300/90 hover:bg-white/[0.06] hover:text-white'
                  }`
                }
                title={collapsed ? item.label : undefined}
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      className={`h-[18px] w-[18px] shrink-0 transition-colors ${
                        isActive ? 'text-white' : 'text-slate-400 group-hover:text-white'
                      }`}
                    />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="shrink-0 border-t border-white/[0.08] p-3">
          <div
            className={`flex items-center rounded-xl bg-white/[0.04] border border-white/[0.05] py-2.5 ${
              collapsed ? 'justify-center px-0' : 'gap-3 px-3'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#6F82FF]" />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">{user.name}</p>
                <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div
        className={`flex min-h-screen flex-col min-w-0 transition-[padding] duration-300 ease-in-out ${
          collapsed ? 'md:pl-[92px]' : 'md:pl-[286px]'
        }`}
      >
        {/* Topbar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 backdrop-blur-xs px-4 lg:px-6 md:mx-4 md:mt-4 md:rounded-2xl md:border">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="relative flex-1 hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search tasks, circulars, teachers..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 py-1.5 text-sm text-slate-700 placeholder:text-slate-400 focus:border-blue-900 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden md:inline-block text-xs font-medium text-slate-500">
              {getISTFullDate()}
            </span>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                  <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-lg z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                    <span className="text-sm font-semibold text-slate-900">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-xs font-medium text-blue-700 hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {notifData?.items?.length ? (
                      notifData.items.slice(0, 6).map((n) => (
                        <div
                          key={n._id}
                          className={`px-4 py-3 text-xs ${n.isRead ? 'bg-white' : 'bg-blue-50/40'}`}
                        >
                          <p className="font-semibold text-slate-900">{n.title}</p>
                          <p className="mt-0.5 text-slate-600">{n.message}</p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {formatISTDateTime(n.createdAt)}
                          </p>
                        </div>
                      ))
                    ) : (
                      <div className="px-4 py-6 text-center text-xs text-slate-500">
                        No notifications yet.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm hover:bg-slate-50"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                  {user.name.charAt(0).toUpperCase()}
                </div>
                <span className="hidden sm:inline font-medium text-slate-700 max-w-32 truncate">
                  {user.name}
                </span>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-50">
                  <div className="border-b border-slate-100 px-4 py-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{user.name}</p>
                    <p className="text-xs text-slate-500 truncate">{roleLabel}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setProfileModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <UserIcon className="h-4 w-4" /> Profile & Preferences
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page body */}
        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">
          <Outlet context={{ searchTerm }} />
        </main>
      </div>

      <ProfileModal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} />
    </div>
  );
};
