import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  deleteProductImage,
  reorderProductImages,
  setMainProductImage,
  setSecondaryProductImage,
  uploadProductImages,
} from '../services/image.service.js';

export const postProductImages = asyncHandler(async (req, res) => {
  const files = [...(req.files?.images || []), ...(req.files?.image || [])];
  const variantId = req.body?.variantId ? Number(req.body.variantId) : null;
  const altText = req.body?.altText ? String(req.body.altText).trim().slice(0, 255) : null;
  const makeFirstMain = req.body?.isMain === 'true' || req.body?.isPrimary === 'true' || req.body?.isMain === true;

  const images = await uploadProductImages(req.params.id, files, {
    variantId: Number.isInteger(variantId) && variantId > 0 ? variantId : null,
    altText,
    makeFirstMain,
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Product images uploaded successfully',
    data: { images },
  });
});

export const patchMainProductImage = asyncHandler(async (req, res) => {
  const images = await setMainProductImage(req.params.id, req.params.imageId, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Main product image updated',
    data: { images },
  });
});

export const patchSecondaryProductImage = asyncHandler(async (req, res) => {
  const images = await setSecondaryProductImage(req.params.id, req.body.imageId, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: req.body.imageId === null ? 'Secondary product image removed' : 'Secondary product image updated',
    data: { images },
  });
});

export const patchReorderProductImages = asyncHandler(async (req, res) => {
  const images = await reorderProductImages(req.params.id, req.body.imageIds, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Product images reordered',
    data: { images },
  });
});

export const removeProductImage = asyncHandler(async (req, res) => {
  const images = await deleteProductImage(req.params.id, req.params.imageId, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'Product image deleted',
    data: { images },
  });
});
