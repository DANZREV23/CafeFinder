import { Router } from 'express';
import { fulfillmentController } from '../controllers/fulfillmentController.js';
import { submissionRateLimit } from '../config/security.js';

const router = Router();

router.post('/delivery/:provider', submissionRateLimit, fulfillmentController.handleDeliveryWebhook);

export default router;
