import { getSystemHealth } from '../services/health.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getHealth = asyncHandler(async (_req, res) => {
  const health = await getSystemHealth();
  return sendSuccess(res, { data: health });
});

export const getReadiness = asyncHandler(async (_req, res) => {
  const health = await getSystemHealth();
  const isReady = health.database.status === 'connected';
  return res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: health,
  });
});
