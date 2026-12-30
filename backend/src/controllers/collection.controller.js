import { asyncHandler } from '../utils/asyncHandler.js';
import { sendPaginated, sendSuccess } from '../utils/apiResponse.js';
import { resolveRequestLanguage } from '../utils/language.js';
import {
  createCollection,
  deleteCollection,
  getCollectionBySlug,
  listCollections,
  setCollectionProducts,
  updateCollection,
} from '../services/collection.service.js';

export const getPublicCollections = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const collections = await listCollections({ publicOnly: true, lang });
  return sendSuccess(res, { data: { collections } });
});

export const getPublicCollectionBySlug = asyncHandler(async (req, res) => {
  const lang = req.query.lang || resolveRequestLanguage(req);
  const result = await getCollectionBySlug(req.params.slug, {
    page: req.query.page,
    limit: req.query.limit,
    lang,
  });
  return sendPaginated(res, {
    data: {
      collection: result.collection,
      products: result.products,
    },
    page: result.page,
    limit: result.limit,
    total: result.total,
  });
});

export const getAdminCollections = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const collections = await listCollections({ publicOnly: false, lang });
  return sendSuccess(res, { data: { collections } });
});

export const postAdminCollection = asyncHandler(async (req, res) => {
  const collection = await createCollection(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Collection created successfully',
    data: { collection },
  });
});

export const putAdminCollection = asyncHandler(async (req, res) => {
  const collection = await updateCollection(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Collection updated successfully',
    data: { collection },
  });
});

export const putAdminCollectionProducts = asyncHandler(async (req, res) => {
  const result = await setCollectionProducts(req.params.id, req.body.productIds, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Collection products updated',
    data: result,
  });
});

export const removeAdminCollection = asyncHandler(async (req, res) => {
  const result = await deleteCollection(req.params.id, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Collection deleted successfully',
    data: result,
  });
});
