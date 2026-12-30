import { Router } from 'express';
import {
  getAdminAttributes,
  postAdminAttribute,
  postAdminAttributeValue,
} from '../controllers/attribute.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createAttributeSchema,
  createAttributeValueSchema,
} from '../validators/attribute.validator.js';

const router = Router();

router.use(requireAdminAuth);

router.get('/', requirePermission('products.view'), getAdminAttributes);
router.post(
  '/',
  requirePermission('products.manage'),
  validate({ body: createAttributeSchema }),
  postAdminAttribute
);
router.post(
  '/:id/values',
  requirePermission('products.manage'),
  validate({ params: idParamSchema, body: createAttributeValueSchema }),
  postAdminAttributeValue
);

export default router;
