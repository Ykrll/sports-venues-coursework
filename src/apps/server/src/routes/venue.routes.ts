import { Router } from 'express';
import { venueController } from '../controllers/venue.controller';
import { optionalAuthenticate, authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roles';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { idParamsSchema } from '../schemas/common.schemas';
import {
  createVenueSchema,
  listVenuesQuerySchema,
  updateVenueSchema,
} from '../schemas/venue.schemas';

const router = Router();

router.get(
  '/',
  optionalAuthenticate,
  validate(listVenuesQuerySchema, 'query'),
  asyncHandler(venueController.list)
);

router.get(
  '/:id',
  optionalAuthenticate,
  validate(idParamsSchema, 'params'),
  asyncHandler(venueController.getById)
);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate(createVenueSchema),
  asyncHandler(venueController.create)
);

router.patch(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate(idParamsSchema, 'params'),
  validate(updateVenueSchema),
  asyncHandler(venueController.update)
);

router.delete(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate(idParamsSchema, 'params'),
  asyncHandler(venueController.remove)
);

export default router;
