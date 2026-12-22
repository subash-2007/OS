import { Response, Router } from 'express';
import { env } from '../config/env';
import { authenticate, authorize } from '../middleware/auth';
import { EmailAccount } from '../models/EmailAccount';
import { loginUserByVerifiedGoogleEmail } from '../services/authService';
import {
  exchangeGoogleLoginEmail,
  generateGoogleAuthUrl,
  generateGoogleLoginUrl,
  handleGoogleOAuthCallback,
  isGoogleOAuthConfigured,
  verifyOAuthState,
} from '../services/googleOAuthService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

const router = Router();

router.get(
  '/google/login-url',
  asyncHandler(async (_req, res: Response) => {
    const url = generateGoogleLoginUrl();
    res.json({
      success: true,
      data: { url, configured: isGoogleOAuthConfigured() },
    });
  })
);

router.get(
  '/google/url',
  authenticate,
  authorize('TEACHER'),
  asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
    if (!req.user?.departmentId) {
      throw new AppError('Teacher department not assigned', 400, 'NO_DEPARTMENT');
    }
    const url = generateGoogleAuthUrl(req.user._id, req.user.departmentId);
    res.json({
      success: true,
      data: { url, configured: isGoogleOAuthConfigured() },
    });
  })
);

router.get(
  '/google/callback',
  asyncHandler(async (req, res: Response) => {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    if (!code || !state) {
      throw new AppError('Missing OAuth code or state', 400, 'MISSING_OAUTH_PARAMS');
    }

    const parsedState = verifyOAuthState(state);
    if (parsedState.mode === 'login') {
      try {
        const email = await exchangeGoogleLoginEmail(code);
        const session = await loginUserByVerifiedGoogleEmail(email, req);
        res.cookie('refreshToken', session.refreshToken, {
          httpOnly: true,
          sameSite: 'lax',
          secure: env.nodeEnv === 'production',
          maxAge: 7 * 24 * 60 * 60 * 1000,
        });
        res.redirect(
          `${env.frontendUrl}/login?accessToken=${encodeURIComponent(session.accessToken)}`
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
        res.redirect(`${env.frontendUrl}/login?oauthError=${encodeURIComponent(msg)}`);
      }
      return;
    }

    const account = await handleGoogleOAuthCallback(code, state);
    await recordAuditLog({
      userId: account.teacherId,
      action: 'GOOGLE_OAUTH_CONNECTED',
      entityType: 'EmailAccount',
      entityId: account._id,
      departmentId: account.departmentId,
      newValue: { emailAddress: account.emailAddress },
    });

    res.redirect(`${env.frontendUrl}/teacher/email?oauth=connected`);
  })
);

router.post(
  '/google/disconnect',
  authenticate,
  authorize('TEACHER'),
  asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
    const account = await EmailAccount.findOneAndUpdate(
      { teacherId: req.user!._id, provider: 'GMAIL' },
      {
        connectionStatus: 'DISCONNECTED',
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
      },
      { new: true }
    );
    res.json({ success: true, data: account });
  })
);

export default router;
