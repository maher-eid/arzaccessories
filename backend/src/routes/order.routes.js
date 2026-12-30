import { Router } from 'express';
import { getOrderTracking, postOrder } from '../controllers/order.controller.js';
import { orderLimiter } from '../middleware/security.js';
import { validate } from '../middleware/validate.js';
import { createOrderSchema, trackOrderQuerySchema } from '../validators/order.validator.js';

const router = Router();

router.post('/', orderLimiter, validate({ body: createOrderSchema }), postOrder);
router.get('/track', validate({ query: trackOrderQuerySchema }), getOrderTracking);

export default router;
