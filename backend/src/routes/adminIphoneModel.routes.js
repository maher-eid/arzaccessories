import { Router } from 'express';
import {
  getAdminIphoneModels,
  patchAdminIphoneModelsReorder,
  patchAdminIphoneModelStatus,
  postAdminIphoneModel,
  putAdminIphoneModel,
  removeAdminIphoneModel,
} from '../controllers/iphoneModel.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createIphoneModelSchema,
  iphoneModelStatusSchema,
  reorderIphoneModelsSchema,
  updateIphoneModelSchema,
} from '../validators/iphoneModel.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get('/', requirePermission('products.view'), getAdminIphoneModels);
router.post(
  '/',
  requirePermission('products.manage'),
  validate({ body: createIphoneModelSchema }),
  postAdminIphoneModel
);
router.patch(
  '/reorder',
  requirePermission('products.manage'),
  validate({ body: reorderIphoneModelsSchema }),
  patchAdminIphoneModelsReorder
);
router.put(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: updateIphoneModelSchema }),
  putAdminIphoneModel
);
router.patch(
  '/:id/status',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: iphoneModelStatusSchema }),
  patchAdminIphoneModelStatus
);
router.delete(
  '/:id',
  requirePermission('products.manage'),
  validate({ params: idParamSchema }),
  removeAdminIphoneModel
);

export default router;
