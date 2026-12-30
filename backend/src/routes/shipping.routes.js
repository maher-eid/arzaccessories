import { Router } from 'express';
import { fetchShippingOptions, postShippingQuote } from '../controllers/shipping.controller.js';
import { validate } from '../middleware/validate.js';
import { quoteShippingSchema } from '../validators/settings.validator.js';

const router = Router();

router.get('/options', fetchShippingOptions);
router.post('/quote', validate({ body: quoteShippingSchema }), postShippingQuote);

export default router;
