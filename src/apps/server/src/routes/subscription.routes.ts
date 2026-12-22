import { Router } from 'express';
import { subscriptionController } from '../controllers/subscription.controller';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roles';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import {
  createSubscriptionSchema,
  listSubscriptionsQuerySchema,
} from '../schemas/subscription.schemas';

const router = Router();

router.use(authenticate);

router.get('/my', asyncHandler(subscriptionController.getMy));

router.post(
  '/',
  validate(createSubscriptionSchema),
  asyncHandler(subscriptionController.create)
);

router.get(
  '/',
  requireRole('ADMIN'),
  validate(listSubscriptionsQuerySchema, 'query'),
  asyncHandler(subscriptionController.listAll)
);

export default router;
