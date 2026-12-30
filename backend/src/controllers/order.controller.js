import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/apiResponse.js';
import {
  createGuestOrder,
  getAdminOrderById,
  getAdminOrderInvoice,
  listAdminOrders,
  trackPublicOrder,
  updateAdminOrderNotes,
  updateAdminOrderStatus,
} from '../services/order.service.js';

function redactOrder(order, req) {
  if (!order) return order;
  const safe = { ...order };
  delete safe.trackingToken;
  const canViewCustomerData =
    req.admin.permissions.includes('customers.view') || req.admin.roles.includes('super_admin');
  const canViewCosts =
    req.admin.permissions.includes('analytics.view') || req.admin.roles.includes('super_admin');

  if (!canViewCustomerData) {
    for (const key of [
      'customerName',
      'customerPhone',
      'customerEmail',
      'shippingCountry',
      'shippingCity',
      'shippingArea',
      'shippingAddress',
      'shippingBuildingDetails',
      'deliveryNotes',
      'customerNote',
    ]) {
      delete safe[key];
    }
  }
  if (Array.isArray(safe.items)) {
    safe.items = safe.items.map((item) => {
      const itemData = { ...item };
      if (!canViewCosts) delete itemData.costPrice;
      if (!canViewCustomerData) {
        delete itemData.customizationNotes;
        delete itemData.customizationImagePath;
      }
      return itemData;
    });
  }
  return safe;
}

function redactOrderListItem(order, req) {
  const safe = { ...order };
  if (!req.admin.permissions.includes('customers.view') && !req.admin.roles.includes('super_admin')) {
    delete safe.customerName;
    delete safe.customerPhone;
    delete safe.shippingCity;
    delete safe.shippingArea;
  }
  return safe;
}

export const postOrder = asyncHandler(async (req, res) => {
  const headerIdempotencyKey = req.get('idempotency-key') || null;
  const result = await createGuestOrder(req.body, {
    headerIdempotencyKey,
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Order already placed (idempotent replay)'
      : 'Order placed successfully',
    data: {
      order: result.order,
      idempotentReplay: result.idempotentReplay,
    },
  });
});

export const getOrderTracking = asyncHandler(async (req, res) => {
  const order = await trackPublicOrder(req.query);
  return sendSuccess(res, { data: { order } });
});

export const getAdminOrders = asyncHandler(async (req, res) => {
  const result = await listAdminOrders(req.query);
  return sendPaginated(res, {
    data: result.items.map((order) => redactOrderListItem(order, req)),
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminOrder = asyncHandler(async (req, res) => {
  const order = await getAdminOrderById(req.params.id);
  return sendSuccess(res, { data: { order: redactOrder(order, req) } });
});

export const patchAdminOrderStatus = asyncHandler(async (req, res) => {
  const order = await updateAdminOrderStatus(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Order status updated successfully',
    data: { order: redactOrder(order, req) },
  });
});

export const patchAdminOrderNotes = asyncHandler(async (req, res) => {
  const order = await updateAdminOrderNotes(req.params.id, req.body.adminNote, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Order notes updated successfully',
    data: { order: redactOrder(order, req) },
  });
});

export const getAdminOrderInvoiceDoc = asyncHandler(async (req, res) => {
  const invoice = await getAdminOrderInvoice(req.params.id);
  const canViewCustomerData =
    req.admin.permissions.includes('customers.view') || req.admin.roles.includes('super_admin');
  if (!canViewCustomerData) delete invoice.customer;
  return sendSuccess(res, {
    data: { invoice },
  });
});
