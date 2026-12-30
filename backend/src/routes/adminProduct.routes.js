import { Router } from 'express';
import {
  getAdminProduct,
  getAdminProducts,
  patchAdminProductStatus,
  postAdminProduct,
  putAdminProduct,
  removeAdminProduct,
} from '../controllers/product.controller.js';
import {
  patchMainProductImage,
  patchReorderProductImages,
  patchSecondaryProductImage,
  postProductImages,
  removeProductImage,
} from '../controllers/image.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { uploadProductImagesMiddleware } from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createProductSchema,
  listProductsQuerySchema,
  productImageParamsSchema,
  reorderImagesSchema,
  setSecondaryImageSchema,
  updateProductSchema,
  updateProductStatusSchema,
} from '../validators/product.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get(
  '/',
  requirePermission('products.view'),
  validate({ query: listProductsQuerySchema }),
  getAdminProducts
);
router.post(
  '/',
  requirePermission('products.manage'),
  validate({ body: createProductSchema }),
  postAdminProduct
);
router.get(
  '/:id',
  requirePermission('products.view'),
  validate({ params: idParamSchema }),
  getAdminProduct
);
router.put(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: updateProductSchema }),
  putAdminProduct
);
router.patch(
  '/:id/status',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: updateProductStatusSchema }),
  patchAdminProductStatus
);
router.delete(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  removeAdminProduct
);

// Product image management
router.post(
  '/:id/images',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  uploadProductImagesMiddleware,
  postProductImages
);
router.patch(
  '/:id/images/reorder',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: reorderImagesSchema }),
  patchReorderProductImages
);
router.patch(
  '/:id/images/:imageId/main',
  requirePermission('products.manage'),
  validate({ params: productImageParamsSchema }),
  patchMainProductImage
);
router.patch(
  '/:id/images/secondary',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: setSecondaryImageSchema }),
  patchSecondaryProductImage
);
router.delete(
  '/:id/images/:imageId',
  requirePermission('products.manage'),
  validate({ params: productImageParamsSchema }),
  removeProductImage
);

export default router;
