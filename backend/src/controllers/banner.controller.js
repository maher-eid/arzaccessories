import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { listStorefrontBanners } from '../services/banner.service.js';

export const fetchStorefrontBanners = asyncHandler(async (_req, res) => {
  const banners = await listStorefrontBanners();
  return sendSuccess(res, { data: { banners } });
});
