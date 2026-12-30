import { Router } from 'express';
import {
  getBestSellerProducts,
  getFeaturedProducts,
  getNewArrivalProducts,
  getPublicProduct,
  getPublicProducts,
  searchPublicProducts,
} from '../controllers/product.controller.js';
import { validate } from '../middleware/validate.js';
import { slugParamSchema } from '../validators/common.validator.js';
import { listProductsQuerySchema } from '../validators/product.validator.js';

const router = Router();

router.get('/', validate({ query: listProductsQuerySchema }), getPublicProducts);
router.get('/featured', validate({ query: listProductsQuerySchema }), getFeaturedProducts);
router.get('/new-arrivals', validate({ query: listProductsQuerySchema }), getNewArrivalProducts);
router.get('/best-sellers', validate({ query: listProductsQuerySchema }), getBestSellerProducts);
router.get('/search', validate({ query: listProductsQuerySchema }), searchPublicProducts);
router.get('/:slug', validate({ params: slugParamSchema }), getPublicProduct);

export default router;
