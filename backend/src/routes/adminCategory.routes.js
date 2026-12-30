import { Router } from 'express';
import {
  deleteAdminCategoryImage,
  getAdminCategories,
  patchAdminCategoryStatus,
  postAdminCategory,
  postAdminCategoryImage,
  putAdminCategory,
  removeAdminCategory,
} from '../controllers/category.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { uploadCategoryImageMiddleware } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  categoryStatusSchema,
  createCategorySchema,
  updateCategorySchema,
} from '../validators/category.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get('/', requirePermission('products.view'), getAdminCategories);
router.post(
  '/',
  requirePermission('products.manage'),
  validate({ body: createCategorySchema }),
  postAdminCategory
);
router.put(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: updateCategorySchema }),
  putAdminCategory
);
router.patch(
  '/:id/status',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: categoryStatusSchema }),
  patchAdminCategoryStatus
);
router.delete(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  removeAdminCategory
);
router.post(
  '/:id/image',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  uploadCategoryImageMiddleware,
  postAdminCategoryImage
);
router.delete(
  '/:id/image',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  deleteAdminCategoryImage
);

export default router;
