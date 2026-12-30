import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  createIphoneModel,
  deleteIphoneModel,
  listIphoneModels,
  reorderIphoneModels,
  updateIphoneModel,
  updateIphoneModelStatus,
} from '../services/iphoneModel.service.js';

export const getPublicIphoneModels = asyncHandler(async (_req, res) => {
  const models = await listIphoneModels({ activeOnly: true });
  return sendSuccess(res, { data: { models } });
});

export const getAdminIphoneModels = asyncHandler(async (_req, res) => {
  const models = await listIphoneModels({ activeOnly: false });
  return sendSuccess(res, { data: { models } });
});

export const postAdminIphoneModel = asyncHandler(async (req, res) => {
  const model = await createIphoneModel(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'iPhone model created successfully',
    data: { model },
  });
});

export const putAdminIphoneModel = asyncHandler(async (req, res) => {
  const model = await updateIphoneModel(req.params.id, req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'iPhone model updated successfully',
    data: { model },
  });
});

export const patchAdminIphoneModelStatus = asyncHandler(async (req, res) => {
  const result = await updateIphoneModelStatus(req.params.id, req.body.isActive, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'iPhone model status updated',
    data: result,
  });
});

export const patchAdminIphoneModelsReorder = asyncHandler(async (req, res) => {
  const models = await reorderIphoneModels(req.body, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: 'iPhone models reordered',
    data: { models },
  });
});

export const removeAdminIphoneModel = asyncHandler(async (req, res) => {
  const result = await deleteIphoneModel(req.params.id, {
    adminUserId: req.admin.id,
    ipAddress: req.ip,
  });
  return sendSuccess(res, {
    message: result.deleted
      ? 'iPhone model deleted'
      : 'iPhone model deactivated because it is linked to existing products',
    data: result,
  });
});
