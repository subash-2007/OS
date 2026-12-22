import { Router } from 'express';
import {
  listAgentExecutionsHandler,
  retryAgentExecutionHandler,
  superAdminAnalyticsHandler,
} from '../controllers/agentFeatureController';
import {
  createDepartment,
  createPlatformUser,
  getAIConfigAndIntegrations,
  getSuperAdminDashboard,
  listAIProcessingLogs,
  listAllUsers,
  listAuditLogs,
  listDepartments,
  toggleUserStatus,
  updateAIConfig,
} from '../controllers/superAdminController';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { createDepartmentSchema, createUserSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate, authorize('SUPER_ADMIN'));

router.get('/dashboard', getSuperAdminDashboard);
router.get('/departments', listDepartments);
router.post('/departments', validate(createDepartmentSchema), createDepartment);
router.get('/users', listAllUsers);
router.post('/users', validate(createUserSchema), createPlatformUser);
router.patch('/users/:id/toggle-status', toggleUserStatus);
router.get('/audit-logs', listAuditLogs);
router.get('/ai-config', getAIConfigAndIntegrations);
router.patch('/ai-config', updateAIConfig);
router.get('/ai-logs', listAIProcessingLogs);
router.get('/analytics', superAdminAnalyticsHandler);
router.get('/agents/executions', listAgentExecutionsHandler);
router.post('/agents/executions/:id/retry', retryAgentExecutionHandler);

export default router;
