import { Router } from 'express';
import {
  deleteAdminCoupon,
  getAdminCoupons,
  postAdminCoupon,
  putAdminCoupon,
} from '../controllers/adminPhase4.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { createCouponSchema, updateCouponSchema } from '../validators/adminPhase4.validator.js';

const router = Router();
router.use(requireAdminAuth);
router.get('/', requirePermission('promotions.manage'), getAdminCoupons);
router.post('/', requirePermission('promotions.manage'), validate({ body: createCouponSchema }), postAdminCoupon);
router.put('/:id', requirePermission('promotions.manage'), validate({ params: idParamSchema, body: updateCouponSchema }), putAdminCoupon);
router.delete('/:id', requirePermission('promotions.manage'), validate({ params: idParamSchema }), deleteAdminCoupon);
export default router;
