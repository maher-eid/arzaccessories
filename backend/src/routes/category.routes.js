import { Router } from 'express';
import { getPublicCategories, getPublicCategoryBySlug } from '../controllers/category.controller.js';
import { validate } from '../middleware/validate.js';
import { slugParamSchema } from '../validators/common.validator.js';

const router = Router();

router.get('/', getPublicCategories);
router.get('/:slug', validate({ params: slugParamSchema }), getPublicCategoryBySlug);

export default router;
