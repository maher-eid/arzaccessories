import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { resolveRequestLanguage } from '../utils/language.js';
import {
  createCategory,
  deleteCategory,
  getCategoryBySlug,
  listCategories,
  removeCategoryImage,
  updateCategory,
  updateCategoryStatus,
  uploadCategoryImage,
} from '../services/category.service.js';

export const getPublicCategories = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const result = await listCategories({ publicOnly: true, lang });
  return sendSuccess(res, { data: result });
});

export const getPublicCategoryBySlug = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const category = await getCategoryBySlug(req.params.slug, { lang });
  return sendSuccess(res, { data: { category } });
});

export const getAdminCategories = asyncHandler(async (req, res) => {
  const lang = resolveRequestLanguage(req);
  const result = await listCategories({ publicOnly: false, lang });
  return sendSuccess(res, { data: result });
});

export const postAdminCategory = asyncHandler(async (req, res) => {
  const category = await createCategory(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Category created successfully',
    data: { category },
  });
});

export const putAdminCategory = asyncHandler(async (req, res) => {
  const category = await updateCategory(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Category updated successfully',
    data: { category },
  });
});

export const patchAdminCategoryStatus = asyncHandler(async (req, res) => {
  const result = await updateCategoryStatus(req.params.id, req.body.isActive, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Category status updated',
    data: result,
  });
});

export const removeAdminCategory = asyncHandler(async (req, res) => {
  const result = await deleteCategory(req.params.id, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: result.deleted
      ? 'Category deleted successfully'
      : 'Category deactivated because it is referenced by products or subcategories',
    data: result,
  });
});

export const postAdminCategoryImage = asyncHandler(async (req, res) => {
  const file = req.files?.image?.[0] || req.files?.images?.[0] || null;
  const category = await uploadCategoryImage(req.params.id, file, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Category image uploaded successfully',
    data: { category },
  });
});

export const deleteAdminCategoryImage = asyncHandler(async (req, res) => {
  const category = await removeCategoryImage(req.params.id, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Category image removed successfully',
    data: { category },
  });
});
