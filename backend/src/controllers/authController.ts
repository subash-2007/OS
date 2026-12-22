import bcrypt from 'bcryptjs';
import { Response } from 'express';
import { env } from '../config/env';
import { User } from '../models/User';
import { loginUser, logoutUser, refreshAuthTokens } from '../services/authService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

const REFRESH_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.nodeEnv === 'production',
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/api/auth',
};

export const login = asyncHandler(async (req, res: Response) => {
  const { email, password } = req.body as { email: string; password: string };
  const result = await loginUser(email, password, req);

  res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  res.json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const refresh = asyncHandler(async (req, res: Response) => {
  const token =
    (req.cookies?.refreshToken as string | undefined) ||
    (req.body?.refreshToken as string | undefined);

  if (!token) {
    throw new AppError('Refresh token missing', 401, 'NO_REFRESH_TOKEN');
  }

  const result = await refreshAuthTokens(token);
  res.cookie('refreshToken', result.refreshToken, REFRESH_COOKIE_OPTIONS);
  res.json({
    success: true,
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const logout = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const refreshToken =
    (req.cookies?.refreshToken as string | undefined) ||
    (req.body?.refreshToken as string | undefined);

  if (req.user) {
    await logoutUser(req.user.userId, refreshToken, req);
  }

  res.clearCookie('refreshToken', { path: '/api/auth' });
  res.json({ success: true, message: 'Logged out successfully' });
});

export const getMe = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const user = await User.findById(req.user!._id).populate('departmentId', 'name code');
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }
  res.json({ success: true, data: user });
});

export const changePassword = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { currentPassword, newPassword } = req.body as {
    currentPassword: string;
    newPassword: string;
  };

  const user = await User.findById(req.user!._id).select('+passwordHash');
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }

  user.passwordHash = await bcrypt.hash(newPassword, 12);
  await user.save();

  await recordAuditLog({
    userId: user._id,
    action: 'PASSWORD_CHANGED',
    entityType: 'User',
    entityId: user._id,
    departmentId: user.departmentId ?? null,
    req,
  });

  res.json({ success: true, message: 'Password updated successfully' });
});

export const updatePreferences = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const { whatsappNumber, whatsappConsent, notificationPreferences } = req.body as {
    whatsappNumber?: string;
    whatsappConsent?: boolean;
    notificationPreferences?: Partial<{ inApp: boolean; email: boolean; whatsapp: boolean }>;
  };

  const user = await User.findById(req.user!._id).populate('departmentId', 'name code');
  if (!user) {
    throw new AppError('User not found', 404, 'NOT_FOUND');
  }

  if (whatsappNumber !== undefined) user.whatsappNumber = whatsappNumber;
  if (whatsappConsent !== undefined) user.whatsappConsent = whatsappConsent;
  if (notificationPreferences) {
    user.notificationPreferences = {
      ...user.notificationPreferences,
      ...notificationPreferences,
    };
  }

  await user.save();
  res.json({ success: true, data: user });
});
