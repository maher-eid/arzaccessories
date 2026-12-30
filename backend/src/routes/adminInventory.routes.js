import { Router } from 'express';
import {
  getAdminInventory,
  getAdminInventoryMovements,
  getAdminLowStock,
  getAdminOutOfStock,
  getAdminProductInventory,
  postAdminInventoryAdjust,
} from '../controllers/inventory.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  adjustInventorySchema,
  listInventoryQuerySchema,
  listMovementsQuerySchema,
  productIdParamSchema,
  stockThresholdQuerySchema,
} from '../validators/inventory.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get(
  '/',
  requirePermission('inventory.view'),
  validate({ query: listInventoryQuerySchema }),
  getAdminInventory
);
router.get(
  '/movements',
  requirePermission('inventory.view'),
  validate({ query: listMovementsQuerySchema }),
  getAdminInventoryMovements
);
router.get(
  '/low-stock',
  requirePermission('inventory.view'),
  validate({ query: stockThresholdQuerySchema }),
  getAdminLowStock
);
router.get(
  '/out-of-stock',
  requirePermission('inventory.view'),
  validate({ query: stockThresholdQuerySchema }),
  getAdminOutOfStock
);
router.post(
  '/adjust',
  requirePermission('inventory.manage'),
  validate({ body: adjustInventorySchema }),
  postAdminInventoryAdjust
);
router.get(
  '/:productId',
  requirePermission('inventory.view'),
  validate({ params: productIdParamSchema }),
  getAdminProductInventory
);

export default router;
