import { Router } from 'express';
import { fetchStorefrontBanners } from '../controllers/banner.controller.js';

const router = Router();

router.get('/', fetchStorefrontBanners);

export default router;
