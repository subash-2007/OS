import { Router } from 'express';
import {
  changePassword,
  getMe,
  login,
  logout,
  refresh,
  updatePreferences,
} from '../controllers/authController';
import { authenticate } from '../middleware/auth';
import { validate } from '../middleware/validate';
import {
  changePasswordSchema,
  loginSchema,
  refreshSchema,
  updatePreferencesSchema,
} from '../validators/schemas';

const router = Router();

router.post('/login', validate(loginSchema), login);
router.post('/refresh', validate(refreshSchema), refresh);
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getMe);
router.patch('/me/password', authenticate, validate(changePasswordSchema), changePassword);
router.patch('/me/preferences', authenticate, validate(updatePreferencesSchema), updatePreferences);

export default router;
