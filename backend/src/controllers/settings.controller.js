import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  getAllSettingsDetailed,
  getPublicSettings,
  updateSettings,
} from '../services/settings.service.js';
import { removeStoreLogo, uploadStoreLogo } from '../services/branding.service.js';
import {
  createBanner,
  deleteBanner,
  listAdminBanners,
  reorderBanners,
  updateBanner,
} from '../services/banner.service.js';
import {
  createDeliveryArea,
  deleteDeliveryArea,
  getAdminShippingConfig,
  updateDefaultShippingFee,
  updateDeliveryArea,
} from '../services/shipping.service.js';

export const fetchPublicSettings = asyncHandler(async (_req, res) => {
  const settings = await getPublicSettings();
  return sendSuccess(res, { data: { settings } });
});

export const fetchAdminSettings = asyncHandler(async (_req, res) => {
  const settings = await getAllSettingsDetailed();
  return sendSuccess(res, { data: { settings } });
});

export const saveAdminSettings = asyncHandler(async (req, res) => {
  const settings = await updateSettings(req.body.settings, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Store settings updated successfully',
    data: { settings },
  });
});

export const postAdminStoreLogo = asyncHandler(async (req, res) => {
  const branding = await uploadStoreLogo(req.params.variant, req.file, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Store logo saved successfully',
    data: { branding },
  });
});

export const deleteAdminStoreLogo = asyncHandler(async (req, res) => {
  const branding = await removeStoreLogo(req.params.variant, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Store logo removed successfully',
    data: { branding },
  });
});

export const fetchAdminBanners = asyncHandler(async (_req, res) => {
  const banners = await listAdminBanners();
  return sendSuccess(res, { data: { banners } });
});

export const postAdminBanner = asyncHandler(async (req, res) => {
  const banner = await createBanner(req.body, req.file, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Homepage banner created successfully',
    data: { banner },
  });
});

export const putAdminBanner = asyncHandler(async (req, res) => {
  const banner = await updateBanner(Number(req.params.id), req.body, req.file, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Homepage banner updated successfully',
    data: { banner },
  });
});

export const patchAdminBannerOrder = asyncHandler(async (req, res) => {
  await reorderBanners(req.body.orderedIds, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Homepage banner order saved' });
});

export const deleteAdminBanner = asyncHandler(async (req, res) => {
  await deleteBanner(Number(req.params.id), {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Homepage banner deleted successfully' });
});

export const fetchAdminShippingConfig = asyncHandler(async (_req, res) => {
  const shipping = await getAdminShippingConfig();
  return sendSuccess(res, { data: { shipping } });
});

export const putAdminDefaultShippingFee = asyncHandler(async (req, res) => {
  const shipping = await updateDefaultShippingFee(req.body.defaultFee, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Default shipping fee saved', data: { shipping } });
});

export const postAdminDeliveryArea = asyncHandler(async (req, res) => {
  const shipping = await createDeliveryArea(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { statusCode: 201, data: { shipping } });
});

export const putAdminDeliveryArea = asyncHandler(async (req, res) => {
  const shipping = await updateDeliveryArea(Number(req.params.id), req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Delivery area saved', data: { shipping } });
});

export const deleteAdminDeliveryArea = asyncHandler(async (req, res) => {
  const shipping = await deleteDeliveryArea(Number(req.params.id), {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { message: 'Delivery area deleted', data: { shipping } });
});
