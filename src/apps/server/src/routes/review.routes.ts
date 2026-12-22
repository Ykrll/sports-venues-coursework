import { Router } from 'express';
import { z } from 'zod';
import { reviewController } from '../controllers/review.controller';
import { authenticate } from '../middleware/auth';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { idParamsSchema, uuidSchema } from '../schemas/common.schemas';
import {
  createReviewSchema,
  listReviewsQuerySchema,
  updateReviewSchema,
} from '../schemas/review.schemas';

const router = Router();

const statsQuerySchema = z.object({
  venueId: uuidSchema.optional(),
});

router.get(
  '/',
  validate(listReviewsQuerySchema, 'query'),
  asyncHandler(reviewController.list)
);

router.get(
  '/stats',
  validate(statsQuerySchema, 'query'),
  asyncHandler(reviewController.stats)
);

router.post(
  '/',
  authenticate,
  validate(createReviewSchema),
  asyncHandler(reviewController.create)
);

router.patch(
  '/:id',
  authenticate,
  validate(idParamsSchema, 'params'),
  validate(updateReviewSchema),
  asyncHandler(reviewController.update)
);

router.delete(
  '/:id',
  authenticate,
  validate(idParamsSchema, 'params'),
  asyncHandler(reviewController.remove)
);

export default router;
