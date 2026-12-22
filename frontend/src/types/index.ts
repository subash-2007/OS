export type UserRole = 'SUPER_ADMIN' | 'DEPARTMENT_ADMIN' | 'TEACHER';
export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface Department {
  _id: string;
  name: string;
  code: string;
  description?: string;
  status: 'ACTIVE' | 'INACTIVE';
  teacherCount?: number;
  adminCount?: number;
}

export interface User {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  departmentId?: Department | string | null;
  employeeId?: string;
  designation?: string;
  subjects: string[];
  phoneNumber?: string;
  whatsappNumber?: string;
  whatsappVerified: boolean;
  whatsappConsent: boolean;
  profileImage?: string | null;
  status: UserStatus;
  notificationPreferences: {
    inApp: boolean;
    email: boolean;
    whatsapp: boolean;
  };
  lastLoginAt?: string;
  createdAt: string;
}

export type AssignmentStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'OVERDUE'
  | 'CANCELLED'
  | 'AWAITING_CLARIFICATION';

export interface TaskItem {
  _id: string;
  title: string;
  description?: string;
  category: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  sourceType: string;
  deadline?: string | null;
  startDate?: string | null;
  overallStatus: AssignmentStatus;
  createdBy?: { _id: string; name: string; email: string };
  createdAt: string;
}

export interface TaskAssignmentItem {
  _id: string;
  taskId: TaskItem;
  teacherId: User | string;
  assignmentStatus: AssignmentStatus;
  progressPercentage: number;
  assignedAt: string;
  completedAt?: string | null;
  remarks?: string;
}

export interface NotificationItem {
  _id: string;
  title: string;
  message: string;
  notificationType: string;
  channel: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  _id: string;
  userId?: { _id: string; name: string; email: string; role: UserRole } | null;
  action: string;
  entityType: string;
  entityId?: string;
  timestamp: string;
  newValue?: Record<string, unknown>;
}
