import { Router } from 'express';
import {
  getAdminAccessUsers,
  getAdminRoles,
  patchAdminAccessUser,
  postAdminAccessUser,
  postAdminRole,
  putAdminRolePermissions,
} from '../controllers/adminPhase4.controller.js';
import { requireAdminAuth, requirePermission, requireSuperAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  adminUserQuerySchema,
  createAdminRoleSchema,
  createAdminUserSchema,
  updateAdminUserSchema,
  updateRolePermissionsSchema,
} from '../validators/adminPhase4.validator.js';

const router = Router();
router.use(requireAdminAuth, requirePermission('admins.manage'), requireSuperAdmin);
router.get('/users', validate({ query: adminUserQuerySchema }), getAdminAccessUsers);
router.post('/users', validate({ body: createAdminUserSchema }), postAdminAccessUser);
router.patch('/users/:id', validate({ params: idParamSchema, body: updateAdminUserSchema }), patchAdminAccessUser);
router.get('/roles', getAdminRoles);
router.post('/roles', validate({ body: createAdminRoleSchema }), postAdminRole);
router.put('/roles/:id/permissions', validate({ params: idParamSchema, body: updateRolePermissionsSchema }), putAdminRolePermissions);
export default router;
