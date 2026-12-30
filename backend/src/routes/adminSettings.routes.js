import { Router } from 'express';
import {
  deleteAdminBanner,
  deleteAdminDeliveryArea,
  deleteAdminStoreLogo,
  fetchAdminBanners,
  fetchAdminSettings,
  fetchAdminShippingConfig,
  patchAdminBannerOrder,
  postAdminBanner,
  postAdminDeliveryArea,
  postAdminStoreLogo,
  putAdminBanner,
  putAdminDefaultShippingFee,
  putAdminDeliveryArea,
  saveAdminSettings,
} from '../controllers/settings.controller.js';
import { requireAdminAuth, requirePermission } from '../middleware/auth.js';
import {
  uploadBannerImageMiddleware,
  uploadBrandLogoMiddleware,
} from '../middleware/upload.js';
import { validate } from '../middleware/validate.js';
import {
  createBannerSchema,
  createDeliveryAreaSchema,
  reorderBannersSchema,
  updateBannerSchema,
  updateDefaultShippingFeeSchema,
  updateDeliveryAreaSchema,
  updateSettingsSchema,
} from '../validators/settings.validator.js';
import { z } from 'zod/v3';

const router = Router();

router.use(requireAdminAuth);

router.get('/', requirePermission('settings.manage'), fetchAdminSettings);
router.put(
  '/',
  requirePermission('settings.manage'),
  validate({ body: updateSettingsSchema }),
  saveAdminSettings
);
router.get('/banners', requirePermission('settings.manage'), fetchAdminBanners);
router.post(
  '/banners',
  requirePermission('settings.manage'),
  uploadBannerImageMiddleware,
  validate({ body: createBannerSchema }),
  postAdminBanner
);
router.patch(
  '/banners/reorder',
  requirePermission('settings.manage'),
  validate({ body: reorderBannersSchema }),
  patchAdminBannerOrder
);
router.put(
  '/banners/:id',
  requirePermission('settings.manage'),
  uploadBannerImageMiddleware,
  validate({
    params: z.object({ id: z.coerce.number().int().positive() }),
    body: updateBannerSchema,
  }),
  putAdminBanner
);
router.delete(
  '/banners/:id',
  requirePermission('settings.manage'),
  validate({ params: z.object({ id: z.coerce.number().int().positive() }) }),
  deleteAdminBanner
);
router.get('/shipping', requirePermission('settings.manage'), fetchAdminShippingConfig);
router.put(
  '/shipping',
  requirePermission('settings.manage'),
  validate({ body: updateDefaultShippingFeeSchema }),
  putAdminDefaultShippingFee
);
router.post(
  '/shipping/areas',
  requirePermission('settings.manage'),
  validate({ body: createDeliveryAreaSchema }),
  postAdminDeliveryArea
);
router.put(
  '/shipping/areas/:id',
  requirePermission('settings.manage'),
  validate({
    params: z.object({ id: z.coerce.number().int().positive() }),
    body: updateDeliveryAreaSchema,
  }),
  putAdminDeliveryArea
);
router.delete(
  '/shipping/areas/:id',
  requirePermission('settings.manage'),
  validate({ params: z.object({ id: z.coerce.number().int().positive() }) }),
  deleteAdminDeliveryArea
);
router.post(
  '/branding/logos/:variant',
  requirePermission('settings.manage'),
  validate({ params: z.object({ variant: z.enum(['desktop', 'mobile']) }) }),
  uploadBrandLogoMiddleware,
  postAdminStoreLogo
);
router.delete(
  '/branding/logos/:variant',
  requirePermission('settings.manage'),
  validate({ params: z.object({ variant: z.enum(['desktop', 'mobile']) }) }),
  deleteAdminStoreLogo
);

export default router;
