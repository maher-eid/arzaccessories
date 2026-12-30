import { Router } from 'express';
import { getPublicIphoneModels } from '../controllers/iphoneModel.controller.js';

const router = Router();

router.get('/', getPublicIphoneModels);

export default router;
