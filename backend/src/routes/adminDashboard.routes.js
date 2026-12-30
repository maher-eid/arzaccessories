import { Router } from 'express';
import { getAdminDashboardSummary } from '../controllers/adminPhase4.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(requireAdminAuth);
router.get('/summary', requirePermission('dashboard.view'), getAdminDashboardSummary);
export default router;
