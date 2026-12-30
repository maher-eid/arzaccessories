import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  createAttribute,
  createAttributeValue,
  listAttributes,
} from '../services/attribute.service.js';

export const getAdminAttributes = asyncHandler(async (_req, res) => {
  const attributes = await listAttributes();
  return sendSuccess(res, { data: { attributes } });
});

export const postAdminAttribute = asyncHandler(async (req, res) => {
  const attribute = await createAttribute(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Attribute created successfully',
    data: { attribute },
  });
});

export const postAdminAttributeValue = asyncHandler(async (req, res) => {
  const value = await createAttributeValue(req.params.id, req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Attribute value added successfully',
    data: { value },
  });
});
