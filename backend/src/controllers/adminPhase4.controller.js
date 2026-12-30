import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/apiResponse.js';
import { getDashboardSummary, getSalesAnalytics } from '../services/adminAnalytics.service.js';
import {
  getAdminCustomer,
  listAdminCustomers,
  updateAdminCustomerStatus,
} from '../services/adminCustomer.service.js';
import { createCoupon, deleteCoupon, listCoupons, updateCoupon } from '../services/coupon.service.js';
import {
  createAdminRole,
  createAdminUser,
  listAdminRolesAndPermissions,
  listAdminUsers,
  updateAdminRolePermissions,
  updateAdminUser,
} from '../services/adminAccess.service.js';

export const getAdminDashboardSummary = asyncHandler(async (req, res) => {
  const summary = await getDashboardSummary();
  if (
    !req.admin.permissions.includes('analytics.view') &&
    !req.admin.roles.includes('super_admin')
  ) {
    delete summary.revenueLast30Days;
  }
  return sendSuccess(res, { data: { summary } });
});

export const getAdminSalesAnalytics = asyncHandler(async (req, res) => {
  const analytics = await getSalesAnalytics(req.query);
  return sendSuccess(res, { data: { analytics } });
});

export const getAdminCustomers = asyncHandler(async (req, res) => {
  const result = await listAdminCustomers(req.query);
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminCustomerDetail = asyncHandler(async (req, res) => {
  const customer = await getAdminCustomer(req.params.id);
  return sendSuccess(res, { data: { customer } });
});

export const patchAdminCustomerStatus = asyncHandler(async (req, res) => {
  const customer = await updateAdminCustomerStatus(req.params.id, req.body.isActive, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { data: { customer } });
});

export const getAdminCoupons = asyncHandler(async (_req, res) => {
  const coupons = await listCoupons();
  return sendSuccess(res, { data: { coupons } });
});

export const postAdminCoupon = asyncHandler(async (req, res) => {
  const coupon = await createCoupon(req.body, { adminUserId: req.admin.id, ipAddress: req.ip });
  return sendSuccess(res, { statusCode: 201, data: { coupon } });
});

export const putAdminCoupon = asyncHandler(async (req, res) => {
  const coupon = await updateCoupon(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { data: { coupon } });
});

export const deleteAdminCoupon = asyncHandler(async (req, res) => {
  const result = await deleteCoupon(req.params.id, { adminUserId: req.admin.id, ipAddress: req.ip });
  return sendSuccess(res, { data: result });
});

export const getAdminAccessUsers = asyncHandler(async (req, res) => {
  const result = await listAdminUsers(req.query);
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const postAdminAccessUser = asyncHandler(async (req, res) => {
  const user = await createAdminUser(req.body, { adminUserId: req.admin.id, ipAddress: req.ip });
  return sendSuccess(res, { statusCode: 201, data: { user } });
});

export const patchAdminAccessUser = asyncHandler(async (req, res) => {
  const user = await updateAdminUser(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { data: { user } });
});

export const getAdminRoles = asyncHandler(async (_req, res) => {
  const result = await listAdminRolesAndPermissions();
  return sendSuccess(res, { data: result });
});

export const postAdminRole = asyncHandler(async (req, res) => {
  const role = await createAdminRole(req.body, { adminUserId: req.admin.id, ipAddress: req.ip });
  return sendSuccess(res, { statusCode: 201, data: { role } });
});

export const putAdminRolePermissions = asyncHandler(async (req, res) => {
  const role = await updateAdminRolePermissions(req.params.id, req.body.permissionIds, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, { data: { role } });
});
