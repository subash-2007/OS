import bcrypt from 'bcryptjs';
import { Request } from 'express';
import { User } from '../models/User';
import { AuthUserPayload } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError } from '../utils/errors';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt';

async function issueSessionForUser(user: InstanceType<typeof User>, req: Request) {
  const deptRef = user.departmentId as unknown as { _id?: { toString(): string } } | null;
  const payload: AuthUserPayload = {
    userId: user._id.toString(),
    role: user.role,
    departmentId: deptRef?._id ? deptRef._id.toString() : null,
    email: user.email,
    name: user.name,
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  const refreshHash = hashToken(refreshToken);

  user.refreshTokenHashes = [...user.refreshTokenHashes.slice(-4), refreshHash];
  user.lastLoginAt = new Date();
  await user.save();

  await recordAuditLog({
    userId: user._id,
    action: 'USER_LOGIN',
    entityType: 'User',
    entityId: user._id,
    departmentId: deptRef?._id ? deptRef._id.toString() : null,
    req,
  });

  const safeUser = user.toJSON();
  return { user: safeUser, accessToken, refreshToken };
}

export async function loginUser(email: string, password: string, req: Request) {
  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+passwordHash +refreshTokenHashes')
    .populate('departmentId', 'name code');

  if (!user) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError('Account is deactivated. Contact your administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
  }

  return issueSessionForUser(user, req);
}

export async function loginUserByVerifiedGoogleEmail(email: string, req: Request) {
  const user = await User.findOne({ email: email.toLowerCase() })
    .select('+refreshTokenHashes')
    .populate('departmentId', 'name code');

  if (!user) {
    throw new AppError(
      `No FacultyOS account found for ${email}. Please contact your administrator.`,
      403,
      'ACCOUNT_NOT_PROVISIONED'
    );
  }

  if (user.role === 'SUPER_ADMIN') {
    throw new AppError(
      'Super Admin accounts must sign in using password credentials.',
      403,
      'ROLE_REQUIRES_PASSWORD'
    );
  }

  if (user.status !== 'ACTIVE') {
    throw new AppError('Account is deactivated. Contact your administrator.', 403, 'ACCOUNT_INACTIVE');
  }

  return issueSessionForUser(user, req);
}

export async function refreshAuthTokens(token: string) {
  let decoded: AuthUserPayload;
  try {
    decoded = verifyRefreshToken(token);
  } catch {
    throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  const user = await User.findById(decoded.userId)
    .select('+refreshTokenHashes')
    .populate('departmentId', 'name code');

  if (!user || user.status !== 'ACTIVE') {
    throw new AppError('Account unavailable', 401, 'UNAUTHORIZED');
  }

  const incomingHash = hashToken(token);
  if (!user.refreshTokenHashes.includes(incomingHash)) {
    // Possible token reuse: revoke all refresh tokens
    user.refreshTokenHashes = [];
    await user.save();
    throw new AppError('Refresh token revoked or reused', 401, 'TOKEN_REUSE_DETECTED');
  }

  const deptRef = user.departmentId as unknown as { _id?: { toString(): string } } | null;
  const payload: AuthUserPayload = {
    userId: user._id.toString(),
    role: user.role,
    departmentId: deptRef?._id ? deptRef._id.toString() : null,
    email: user.email,
    name: user.name,
  };

  const newAccessToken = signAccessToken(payload);
  const newRefreshToken = signRefreshToken(payload);
  const newRefreshHash = hashToken(newRefreshToken);

  user.refreshTokenHashes = [
    ...user.refreshTokenHashes.filter((h) => h !== incomingHash).slice(-4),
    newRefreshHash,
  ];
  await user.save();

  return {
    user: user.toJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutUser(userId: string, refreshToken: string | undefined, req: Request) {
  const user = await User.findById(userId).select('+refreshTokenHashes');
  if (user) {
    if (refreshToken) {
      const hash = hashToken(refreshToken);
      user.refreshTokenHashes = user.refreshTokenHashes.filter((h) => h !== hash);
    } else {
      user.refreshTokenHashes = [];
    }
    await user.save();
  }

  await recordAuditLog({
    userId,
    action: 'USER_LOGOUT',
    entityType: 'User',
    entityId: userId,
    req,
  });
}
