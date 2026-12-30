import { Router } from 'express';
import {
  getAdminOrder,
  getAdminOrderInvoiceDoc,
  getAdminOrders,
  patchAdminOrderNotes,
  patchAdminOrderStatus,
} from '../controllers/order.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  listAdminOrdersQuerySchema,
  updateOrderNotesSchema,
  updateOrderStatusSchema,
} from '../validators/order.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get(
  '/',
  requirePermission('orders.view'),
  validate({ query: listAdminOrdersQuerySchema }),
  getAdminOrders
);
router.get(
  '/:id',
  requirePermission('orders.view'),
  validate({ params: idParamSchema }),
  getAdminOrder
);
router.patch(
  '/:id/status',
  requirePermission('orders.manage'),
  validate({ params: idParamSchema, body: updateOrderStatusSchema }),
  patchAdminOrderStatus
);
router.patch(
  '/:id/notes',
  requirePermission('orders.manage'),
  validate({ params: idParamSchema, body: updateOrderNotesSchema }),
  patchAdminOrderNotes
);
router.get(
  '/:id/invoice',
  requirePermission('orders.view'),
  validate({ params: idParamSchema }),
  getAdminOrderInvoiceDoc
);

export default router;
