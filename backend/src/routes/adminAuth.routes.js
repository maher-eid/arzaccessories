import { Router } from 'express';
import { getMe, login, logout, refresh } from '../controllers/auth.controller.js';
import { requireAdminAuth } from '../middleware/auth.js';
import { issueCsrfToken } from '../middleware/csrf.js';
import { authLimiter } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { adminLoginSchema, adminRefreshSchema } from '../validators/auth.validator.js';

const router = Router();

router.get('/csrf', issueCsrfToken);
router.post('/login', authLimiter, validate({ body: adminLoginSchema }), login);
router.post('/refresh', authLimiter, validate({ body: adminRefreshSchema }), refresh);
router.post('/logout', logout);
router.get('/me', requireAdminAuth, getMe);

export default router;
