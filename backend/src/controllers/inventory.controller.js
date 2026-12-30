import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/apiResponse.js';
import {
  adjustInventory,
  getLowStockInventory,
  getOutOfStockInventory,
  getProductInventory,
  listInventory,
  listInventoryMovements,
} from '../services/inventory.service.js';

export const getAdminInventory = asyncHandler(async (req, res) => {
  const result = await listInventory(req.query);
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminProductInventory = asyncHandler(async (req, res) => {
  const inventory = await getProductInventory(req.params.productId);
  return sendSuccess(res, { data: { inventory } });
});

export const postAdminInventoryAdjust = asyncHandler(async (req, res) => {
  const headerIdempotencyKey = req.get('idempotency-key') || null;
  const result = await adjustInventory(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
    headerIdempotencyKey,
  });
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Inventory adjustment already processed (idempotent replay)'
      : 'Inventory adjusted successfully',
    data: result,
  });
});

export const getAdminInventoryMovements = asyncHandler(async (req, res) => {
  const result = await listInventoryMovements(req.query);
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminLowStock = asyncHandler(async (req, res) => {
  const result = await getLowStockInventory(req.query);
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminOutOfStock = asyncHandler(async (req, res) => {
  const result = await getOutOfStockInventory(req.query);
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});
