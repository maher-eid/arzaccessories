import { Router } from 'express';
import {
  getPublicCollectionBySlug,
  getPublicCollections,
} from '../controllers/collection.controller.js';
import { validate } from '../middleware/validate.js';
import { paginationQuerySchema, slugParamSchema } from '../validators/common.validator.js';

const router = Router();

router.get('/', getPublicCollections);
router.get(
  '/:slug',
  validate({ params: slugParamSchema, query: paginationQuerySchema }),
  getPublicCollectionBySlug
);

export default router;
