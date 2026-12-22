import { z } from 'zod';

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Valid email is required'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
  }),
});

export const refreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1).optional(),
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
  }),
});

export const updatePreferencesSchema = z.object({
  body: z.object({
    whatsappNumber: z.string().trim().optional(),
    whatsappConsent: z.boolean().optional(),
    notificationPreferences: z
      .object({
        inApp: z.boolean(),
        email: z.boolean(),
        whatsapp: z.boolean(),
      })
      .partial()
      .optional(),
  }),
});

export const createDepartmentSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(120),
    code: z.string().min(2).max(20),
    description: z.string().max(500).optional(),
  }),
});

export const createUserSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(120),
    email: z.string().email(),
    password: z.string().min(8).optional(),
    role: z.enum(['SUPER_ADMIN', 'DEPARTMENT_ADMIN', 'TEACHER']),
    departmentId: z.string().nullable().optional(),
    employeeId: z.string().max(50).optional(),
    designation: z.string().max(100).optional(),
    subjects: z.array(z.string()).optional(),
    phoneNumber: z.string().max(20).optional(),
    whatsappNumber: z.string().max(20).optional(),
    whatsappConsent: z.boolean().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
});

export const createTeacherSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(120),
    email: z.string().email(),
    password: z.string().min(8).optional(),
    employeeId: z.string().max(50).optional(),
    designation: z.string().max(100).optional(),
    subjects: z.array(z.string()).optional(),
    phoneNumber: z.string().max(20).optional(),
    whatsappNumber: z.string().max(20).optional(),
    whatsappConsent: z.boolean().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
});

export const updateTeacherSchema = z.object({
  body: z.object({
    name: z.string().min(2).max(120).optional(),
    employeeId: z.string().max(50).optional(),
    designation: z.string().max(100).optional(),
    subjects: z.array(z.string()).optional(),
    phoneNumber: z.string().max(20).optional(),
    whatsappNumber: z.string().max(20).optional(),
    whatsappConsent: z.boolean().optional(),
    status: z.enum(['ACTIVE', 'INACTIVE']).optional(),
  }),
});

export const createTaskSchema = z.object({
  body: z.object({
    title: z.string().min(2).max(200),
    description: z.string().max(2000).optional(),
    category: z
      .enum([
        'ACADEMIC_SUBMISSION',
        'EXAMINATION',
        'DEPARTMENT_MEETING',
        'FACULTY_MEETING',
        'DOCUMENTATION',
        'EVENT_COORDINATION',
        'ACADEMIC_REVIEW',
        'ADMINISTRATIVE_ACTIVITY',
        'OTHER',
      ])
      .optional(),
    priority: z.enum(['HIGH', 'MEDIUM', 'LOW']).optional(),
    deadline: z.string().nullable().optional(),
    startDate: z.string().nullable().optional(),
    teacherIds: z.array(z.string()).min(1, 'At least one teacher must be assigned'),
  }),
});

export const updateTaskAssignmentSchema = z.object({
  body: z.object({
    assignmentStatus: z
      .enum([
        'PENDING',
        'IN_PROGRESS',
        'COMPLETED',
        'OVERDUE',
        'CANCELLED',
        'AWAITING_CLARIFICATION',
      ])
      .optional(),
    progressPercentage: z.number().min(0).max(100).optional(),
    remarks: z.string().max(1000).optional(),
  }),
});
