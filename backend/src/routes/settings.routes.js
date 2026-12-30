import { Router } from 'express';
import { fetchPublicSettings } from '../controllers/settings.controller.js';

const router = Router();

router.get('/public', fetchPublicSettings);

export default router;
