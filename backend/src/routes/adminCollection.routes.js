import { Router } from 'express';
import {
  getAdminCollections,
  postAdminCollection,
  putAdminCollection,
  putAdminCollectionProducts,
  removeAdminCollection,
} from '../controllers/collection.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createCollectionSchema,
  setCollectionProductsSchema,
  updateCollectionSchema,
} from '../validators/collection.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get('/', requirePermission('products.view'), getAdminCollections);
router.post(
  '/',
  requirePermission('products.manage'),
  validate({ body: createCollectionSchema }),
  postAdminCollection
);
router.put(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: updateCollectionSchema }),
  putAdminCollection
);
router.put(
  '/:id/products',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: setCollectionProductsSchema }),
  putAdminCollectionProducts
);
router.delete(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  removeAdminCollection
);

export default router;
