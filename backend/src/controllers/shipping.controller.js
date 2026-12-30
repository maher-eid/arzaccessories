import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  getPublicShippingOptions,
  quoteShippingFee,
} from '../services/shipping.service.js';

export const fetchShippingOptions = asyncHandler(async (_req, res) => {
  const shipping = await getPublicShippingOptions();
  return sendSuccess(res, { data: { shipping } });
});

export const postShippingQuote = asyncHandler(async (req, res) => {
  const quote = await quoteShippingFee(req.body);
  return sendSuccess(res, { data: { quote } });
});
