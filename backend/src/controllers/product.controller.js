import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/apiResponse.js';
import { resolveRequestLanguage } from '../utils/language.js';
import {
  archiveOrDeleteProduct,
  createProduct,
  getAdminProductById,
  getPublicProductBySlug,
  listProducts,
  updateProduct,
  updateProductStatus,
} from '../services/product.service.js';

function redactProductCosts(product, canViewCosts) {
  if (!product || canViewCosts) return product;
  const publicProduct = { ...product };
  delete publicProduct.costPrice;
  publicProduct.variants = (product.variants || []).map((variant) => {
    const safeVariant = { ...variant };
    delete safeVariant.costPrice;
    return safeVariant;
  });
  return publicProduct;
}

function canViewCosts(req) {
  return req.admin.permissions.includes('analytics.view') || req.admin.roles.includes('super_admin');
}

export const getPublicProducts = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await listProducts({ ...req.query, lang }, { includePrivate: false });
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getFeaturedProducts = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await listProducts(
    { ...req.query, lang, featured: true },
    { includePrivate: false }
  );
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getNewArrivalProducts = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await listProducts(
    { ...req.query, lang, newArrival: true, sort: 'newest' },
    { includePrivate: false }
  );
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getBestSellerProducts = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await listProducts(
    { ...req.query, lang, bestSeller: true, sort: req.query.sort || 'bestselling' },
    { includePrivate: false }
  );
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const searchPublicProducts = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await listProducts({ ...req.query, lang }, { includePrivate: false });
  return sendPaginated(res, {
    data: result.items,
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getPublicProduct = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const product = await getPublicProductBySlug(req.params.slug, { lang });
  return sendSuccess(res, { data: { product } });
});

export const getAdminProducts = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await listProducts({ ...req.query, lang }, { includePrivate: true });
  return sendPaginated(res, {
    data: result.items.map((product) => redactProductCosts(product, canViewCosts(req))),
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminProduct = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const product = await getAdminProductById(req.params.id, { lang });
  return sendSuccess(res, { data: { product: redactProductCosts(product, canViewCosts(req)) } });
});

export const postAdminProduct = asyncHandler(async (req, res) => {
  const product = await createProduct(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Product created successfully',
    data: { product: redactProductCosts(product, canViewCosts(req)) },
  });
});

export const putAdminProduct = asyncHandler(async (req, res) => {
  const product = await updateProduct(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Product updated successfully',
    data: { product: redactProductCosts(product, canViewCosts(req)) },
  });
});

export const patchAdminProductStatus = asyncHandler(async (req, res) => {
  const result = await updateProductStatus(req.params.id, req.body.status, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Product status updated',
    data: result,
  });
});

export const removeAdminProduct = asyncHandler(async (req, res) => {
  const result = await archiveOrDeleteProduct(req.params.id, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: result.archived
      ? 'Product archived safely to preserve historical records'
      : 'Product deleted successfully',
    data: result,
  });
});
