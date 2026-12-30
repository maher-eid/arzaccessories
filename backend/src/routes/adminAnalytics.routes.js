import { Router } from 'express';
import { getAdminSalesAnalytics } from '../controllers/adminPhase4.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { salesAnalyticsQuerySchema } from '../validators/adminPhase4.validator.js';

const router = Router();
router.use(requireAdminAuth);
router.get('/sales', requirePermission('analytics.view'), validate({ query: salesAnalyticsQuerySchema }), getAdminSalesAnalytics);
export default router;
