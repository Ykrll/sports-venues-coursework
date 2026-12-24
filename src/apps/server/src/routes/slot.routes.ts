import { Router } from 'express';
import { slotController } from '../controllers/slot.controller';
import { authenticate, optionalAuthenticate } from '../middleware/auth';
import { requireRole } from '../middleware/roles';
import { asyncHandler } from '../middleware/asyncHandler';
import { validate } from '../middleware/validate';
import { idParamsSchema } from '../schemas/common.schemas';
import {
  bulkCreateSlotsSchema,
  createSlotSchema,
  listSlotsQuerySchema,
  updateSlotSchema,
} from '../schemas/slot.schemas';

const router = Router();

router.get(
  '/',
  optionalAuthenticate,
  validate(listSlotsQuerySchema, 'query'),
  asyncHandler(slotController.list)
);

router.post(
  '/bulk',
  authenticate,
  requireRole('ADMIN'),
  validate(bulkCreateSlotsSchema),
  asyncHandler(slotController.bulkCreate)
);

router.post(
  '/',
  authenticate,
  requireRole('ADMIN'),
  validate(createSlotSchema),
  asyncHandler(slotController.create)
);

router.get(
  '/:id',
  optionalAuthenticate,
  validate(idParamsSchema, 'params'),
  asyncHandler(slotController.getById)
);

router.patch(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate(idParamsSchema, 'params'),
  validate(updateSlotSchema),
  asyncHandler(slotController.update)
);

router.delete(
  '/:id',
  authenticate,
  requireRole('ADMIN'),
  validate(idParamsSchema, 'params'),
  asyncHandler(slotController.remove)
);

export default router;
