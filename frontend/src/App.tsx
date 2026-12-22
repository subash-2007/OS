import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AcademicManagementPage } from './pages/department-admin/AcademicManagementPage';
import { AdminAcademicCalendarPage } from './pages/department-admin/AdminAcademicCalendarPage';
import { AdminCircularsPage } from './pages/department-admin/AdminCircularsPage';
import { AdminTimetablePage } from './pages/department-admin/AdminTimetablePage';
import { DepartmentAdminDashboard } from './pages/department-admin/DepartmentAdminDashboard';
import { DepartmentTasksPage } from './pages/department-admin/DepartmentTasksPage';
import { TeachersManagementPage } from './pages/department-admin/TeachersManagementPage';
import { LoginPage } from './pages/auth/LoginPage';
import { AIIntegrationsPage } from './pages/super-admin/AIIntegrationsPage';
import { AuditLogsPage } from './pages/super-admin/AuditLogsPage';
import { DepartmentsPage } from './pages/super-admin/DepartmentsPage';
import { SuperAdminDashboard } from './pages/super-admin/SuperAdminDashboard';
import { UsersManagementPage } from './pages/super-admin/UsersManagementPage';
import { AIAssistantPage } from './pages/teacher/AIAssistantPage';
import { CircularReceptionPage } from './pages/teacher/CircularReceptionPage';
import { DocumentIntelligencePage } from './pages/teacher/DocumentIntelligencePage';
import { EmailIntegrationPage } from './pages/teacher/EmailIntegrationPage';
import { ModulePlaceholderPage } from './pages/teacher/ModulePlaceholderPage';
import { MyCalendarPage } from './pages/teacher/MyCalendarPage';
import { TeacherAcademicCalendarPage } from './pages/teacher/TeacherAcademicCalendarPage';
import { TeacherDashboard } from './pages/teacher/TeacherDashboard';
import { TeacherTasksPage } from './pages/teacher/TeacherTasksPage';
import { TeacherTimetablePage } from './pages/teacher/TeacherTimetablePage';
import { getHomePathForRole, ProtectedRoute } from './routes/ProtectedRoute';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const RootRedirect: React.FC = () => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />

            {/* Super Admin Routes */}
            <Route element={<ProtectedRoute allowedRoles={['SUPER_ADMIN']} />}>
              <Route path="/super-admin" element={<AppShell />}>
                <Route index element={<SuperAdminDashboard />} />
                <Route path="departments" element={<DepartmentsPage />} />
                <Route path="users" element={<UsersManagementPage />} />
                <Route path="integrations" element={<AIIntegrationsPage />} />
                <Route path="audit-logs" element={<AuditLogsPage />} />
              </Route>
            </Route>

            {/* Department Admin Routes */}
            <Route element={<ProtectedRoute allowedRoles={['DEPARTMENT_ADMIN']} />}>
              <Route path="/department-admin" element={<AppShell />}>
                <Route index element={<DepartmentAdminDashboard />} />
                <Route path="teachers" element={<TeachersManagementPage />} />
                <Route path="tasks" element={<DepartmentTasksPage />} />
                <Route path="academics" element={<AcademicManagementPage />} />
                <Route path="calendar" element={<AdminAcademicCalendarPage />} />
                <Route path="timetable" element={<AdminTimetablePage />} />
                <Route path="circulars" element={<AdminCircularsPage />} />
              </Route>
            </Route>

            {/* Teacher Portal Routes (Strictly 8 Sidebar Pages) */}
            <Route element={<ProtectedRoute allowedRoles={['TEACHER']} />}>
              <Route path="/teacher" element={<AppShell />}>
                <Route index element={<TeacherDashboard />} />
                <Route path="academic-calendar" element={<TeacherAcademicCalendarPage />} />
                <Route path="timetable" element={<TeacherTimetablePage />} />
                <Route path="tasks" element={<TeacherTasksPage />} />
                <Route path="my-calendar" element={<MyCalendarPage />} />
                <Route path="email" element={<EmailIntegrationPage />} />
                <Route path="circulars" element={<CircularReceptionPage />} />
                <Route path="documents" element={<DocumentIntelligencePage />} />
                <Route path="assistant" element={<AIAssistantPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
