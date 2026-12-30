import { Router } from 'express';
import {
  getAdminCustomerDetail,
  getAdminCustomers,
  patchAdminCustomerStatus,
} from '../controllers/adminPhase4.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { adminCustomerQuerySchema, customerStatusSchema } from '../validators/adminPhase4.validator.js';

const router = Router();
router.use(requireAdminAuth);
router.get('/', requirePermission('customers.view'), validate({ query: adminCustomerQuerySchema }), getAdminCustomers);
router.get('/:id', requirePermission('customers.view'), validate({ params: idParamSchema }), getAdminCustomerDetail);
router.patch(
  '/:id/status',
  requirePermission('customers.manage'),
  validate({ params: idParamSchema, body: customerStatusSchema }),
  patchAdminCustomerStatus
);
export default router;
