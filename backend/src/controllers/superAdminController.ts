import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { Response } from 'express';
import { AIProcessingLog } from '../models/AIProcessingLog';
import { AuditLog } from '../models/AuditLog';
import { Department } from '../models/Department';
import { getGlobalSystemConfig } from '../models/SystemConfig';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

function generateInitialPassword(): string {
  return `Fac@${crypto.randomBytes(4).toString('hex')}`;
}

export const getSuperAdminDashboard = asyncHandler<AuthenticatedRequest>(
  async (_req, res: Response) => {
    const [
      totalDepartments,
      activeDepartments,
      totalDepartmentAdmins,
      totalTeachers,
      activeTeachers,
      totalTasks,
      recentAuditLogs,
    ] = await Promise.all([
      Department.countDocuments(),
      Department.countDocuments({ status: 'ACTIVE' }),
      User.countDocuments({ role: 'DEPARTMENT_ADMIN' }),
      User.countDocuments({ role: 'TEACHER' }),
      User.countDocuments({ role: 'TEACHER', status: 'ACTIVE' }),
      Task.countDocuments(),
      AuditLog.find()
        .sort({ timestamp: -1 })
        .limit(10)
        .populate('userId', 'name email role'),
    ]);

    res.json({
      success: true,
      data: {
        stats: {
          totalDepartments,
          activeDepartments,
          totalDepartmentAdmins,
          totalTeachers,
          activeTeachers,
          totalTasks,
        },
        systemHealth: {
          database: 'CONNECTED',
          aiProvider: process.env.AI_PROVIDER || 'not_configured',
          redis: process.env.REDIS_URL ? 'CONFIGURED' : 'NOT_CONFIGURED',
          uptimeSeconds: Math.floor(process.uptime()),
        },
        recentAuditLogs,
      },
    });
  }
);

export const listDepartments = asyncHandler<AuthenticatedRequest>(async (_req, res: Response) => {
  const departments = await Department.find().sort({ name: 1 }).lean();

  const counts = await User.aggregate([
    { $match: { departmentId: { $ne: null } } },
    {
      $group: {
        _id: { departmentId: '$departmentId', role: '$role' },
        count: { $sum: 1 },
      },
    },
  ]);

  const enriched = departments.map((dept) => {
    const deptIdStr = dept._id.toString();
    const teacherCount =
      counts.find(
        (c) => c._id.departmentId.toString() === deptIdStr && c._id.role === 'TEACHER'
      )?.count ?? 0;
    const adminCount =
      counts.find(
        (c) => c._id.departmentId.toString() === deptIdStr && c._id.role === 'DEPARTMENT_ADMIN'
      )?.count ?? 0;
    return { ...dept, teacherCount, adminCount };
  });

  res.json({ success: true, data: enriched });
});

export const createDepartment = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { name, code, description } = req.body as {
    name: string;
    code: string;
    description?: string;
  };

  const dept = await Department.create({
    name,
    code: code.toUpperCase(),
    description,
    status: 'ACTIVE',
  });

  await recordAuditLog({
    userId: req.user!._id,
    action: 'DEPARTMENT_CREATED',
    entityType: 'Department',
    entityId: dept._id,
    departmentId: dept._id,
    newValue: { name: dept.name, code: dept.code },
    req,
  });

  res.status(201).json({ success: true, data: dept });
});

export const listAllUsers = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
  const role = req.query.role as string | undefined;
  const status = req.query.status as string | undefined;
  const departmentId = req.query.departmentId as string | undefined;
  const search = (req.query.search as string | undefined)?.trim();

  const filter: Record<string, unknown> = {};
  if (role) filter.role = role;
  if (status) filter.status = status;
  if (departmentId) filter.departmentId = departmentId;
  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { employeeId: { $regex: search, $options: 'i' } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .populate('departmentId', 'name code')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items: users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    },
  });
});

export const createPlatformUser = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const {
    name,
    email,
    password,
    role,
    departmentId,
    employeeId,
    designation,
    subjects,
    phoneNumber,
    whatsappNumber,
    whatsappConsent,
    status,
  } = req.body;

  if (role !== 'SUPER_ADMIN' && !departmentId) {
    throw new AppError('Department is required for Department Admins and Teachers', 400, 'VALIDATION_ERROR');
  }

  if (departmentId) {
    const dept = await Department.findById(departmentId);
    if (!dept) {
      throw new AppError('Selected department not found', 404, 'DEPARTMENT_NOT_FOUND');
    }
  }

  const initialPassword = password || generateInitialPassword();
  const passwordHash = await bcrypt.hash(initialPassword, 12);

  const user = await User.create({
    name,
    email: email.toLowerCase(),
    passwordHash,
    role,
    departmentId: role === 'SUPER_ADMIN' ? null : departmentId,
    employeeId,
    designation,
    subjects: subjects ?? [],
    phoneNumber,
    whatsappNumber: whatsappNumber || phoneNumber,
    whatsappConsent: whatsappConsent ?? false,
    status: status ?? 'ACTIVE',
  });

  await recordAuditLog({
    userId: req.user!._id,
    action: 'USER_CREATED',
    entityType: 'User',
    entityId: user._id,
    departmentId: user.departmentId ?? null,
    newValue: { email: user.email, role: user.role },
    req,
  });

  const populated = await User.findById(user._id).populate('departmentId', 'name code');

  res.status(201).json({
    success: true,
    data: {
      user: populated,
      temporaryPassword: password ? undefined : initialPassword,
    },
  });
});

export const toggleUserStatus = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { id } = req.params;
  if (id === req.user!.userId) {
    throw new AppError('You cannot deactivate your own account', 400, 'SELF_DEACTIVATION');
  }

  const user = await User.findById(id).populate('departmentId', 'name code');
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const prevStatus = user.status;
  user.status = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
  await user.save();

  await recordAuditLog({
    userId: req.user!._id,
    action: 'USER_STATUS_CHANGED',
    entityType: 'User',
    entityId: user._id,
    departmentId: user.departmentId ?? null,
    previousValue: { status: prevStatus },
    newValue: { status: user.status },
    req,
  });

  res.json({ success: true, data: user });
});

export const listAuditLogs = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '25', 10)));

  const [logs, total] = await Promise.all([
    AuditLog.find()
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('userId', 'name email role'),
    AuditLog.countDocuments(),
  ]);

  res.json({
    success: true,
    data: {
      items: logs,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    },
  });
});

export const getAIConfigAndIntegrations = asyncHandler<AuthenticatedRequest>(
  async (_req, res: Response) => {
    const config = await getGlobalSystemConfig();
    res.json({
      success: true,
      data: {
        config,
        integrations: {
          llm: {
            provider: process.env.AI_PROVIDER || 'not_configured',
            configured: Boolean(process.env.AI_PROVIDER && process.env.AI_API_KEY),
          },
          gmail: {
            configured: Boolean(process.env.GMAIL_CLIENT_ID && process.env.GMAIL_CLIENT_SECRET),
          },
          outlook: {
            configured: Boolean(
              process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET
            ),
          },
          whatsapp: {
            configured: Boolean(
              process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
            ),
          },
          redis: {
            configured: Boolean(process.env.REDIS_URL),
          },
        },
      },
    });
  }
);

export const updateAIConfig = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { highConfidenceThreshold, mediumConfidenceThreshold, aiProvider } = req.body as {
    highConfidenceThreshold?: number;
    mediumConfidenceThreshold?: number;
    aiProvider?: string;
  };

  const config = await getGlobalSystemConfig();
  if (highConfidenceThreshold !== undefined) {
    config.highConfidenceThreshold = highConfidenceThreshold;
  }
  if (mediumConfidenceThreshold !== undefined) {
    config.mediumConfidenceThreshold = mediumConfidenceThreshold;
  }
  if (aiProvider !== undefined) {
    config.aiProvider = aiProvider;
  }
  await config.save();

  await recordAuditLog({
    userId: req.user!._id,
    action: 'AI_CONFIG_UPDATED',
    entityType: 'SystemConfig',
    entityId: config._id,
    newValue: {
      highConfidenceThreshold: config.highConfidenceThreshold,
      mediumConfidenceThreshold: config.mediumConfidenceThreshold,
      aiProvider: config.aiProvider,
    },
    req,
  });

  res.json({ success: true, data: config });
});

export const listAIProcessingLogs = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '25', 10)));

    const [items, total] = await Promise.all([
      AIProcessingLog.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('teacherId', 'name email')
        .populate('departmentId', 'name code'),
      AIProcessingLog.countDocuments(),
    ]);

    res.json({
      success: true,
      data: {
        items,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
      },
    });
  }
);
