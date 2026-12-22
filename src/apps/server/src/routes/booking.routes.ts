import { Router } from 'express';
import { bookingController } from '../controllers/booking.controller';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roles';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { idParamsSchema } from '../schemas/common.schemas';
import {
  cancelBookingSchema,
  createBookingSchema,
  listBookingsQuerySchema,
  updateBookingStatusSchema,
} from '../schemas/booking.schemas';

const router = Router();

router.use(authenticate);

router.get(
  '/',
  validate(listBookingsQuerySchema, 'query'),
  asyncHandler(bookingController.list)
);

router.post(
  '/',
  validate(createBookingSchema),
  asyncHandler(bookingController.create)
);

router.get(
  '/:id',
  validate(idParamsSchema, 'params'),
  asyncHandler(bookingController.getById)
);

router.post(
  '/:id/pay',
  validate(idParamsSchema, 'params'),
  asyncHandler(bookingController.pay)
);

router.post(
  '/:id/cancel',
  validate(idParamsSchema, 'params'),
  validate(cancelBookingSchema),
  asyncHandler(bookingController.cancel)
);

router.patch(
  '/:id/status',
  requireRole('ADMIN'),
  validate(idParamsSchema, 'params'),
  validate(updateBookingStatusSchema),
  asyncHandler(bookingController.updateStatus)
);

export default router;
