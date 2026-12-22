import { NextFunction, Response } from 'express';
import { User } from '../models/User';
import { AuthenticatedRequest, UserRole } from '../types';
import { AppError } from '../utils/errors';
import { verifyAccessToken } from '../utils/jwt';

export async function authenticate(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : (req.cookies?.accessToken as string | undefined);

    if (!token) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }

    const decoded = verifyAccessToken(token);
    const user = await User.findById(decoded.userId).select(
      '_id name email role departmentId status'
    );

    if (!user) {
      throw new AppError('Account no longer exists', 401, 'UNAUTHORIZED');
    }

    if (user.status !== 'ACTIVE') {
      throw new AppError('Account is deactivated. Contact administrator.', 403, 'ACCOUNT_INACTIVE');
    }

    req.user = {
      _id: user._id,
      userId: user._id.toString(),
      role: user.role,
      departmentId: user.departmentId ?? null,
      email: user.email,
      name: user.name,
      status: user.status,
    };

    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError('Invalid or expired access token', 401, 'INVALID_TOKEN'));
  }
}

export function authorize(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError('You do not have permission to access this resource', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}

export function enforceDepartmentScope(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    return;
  }
  if (req.user.role === 'DEPARTMENT_ADMIN' && !req.user.departmentId) {
    next(new AppError('Department Admin is not assigned to any department', 403, 'NO_DEPARTMENT'));
    return;
  }
  next();
}
