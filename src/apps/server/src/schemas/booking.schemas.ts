import { z } from 'zod';
import {
  NO_NULL_BYTE_MESSAGE,
  dateOnlySchema,
  noNullByte,
  paginationQuerySchema,
  uuidSchema,
} from './common.schemas';

const optionalNotes = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .max(500, 'Комментарий не должен превышать 500 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
    .optional()
);

export const createBookingSchema = z.object({
  slotId: uuidSchema,
  notes: optionalNotes,
});

export const listBookingsQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED']).optional(),
    venueId: uuidSchema.optional(),
    dateFrom: dateOnlySchema.optional(),
    dateTo: dateOnlySchema.optional(),
    scope: z.enum(['own', 'all']).optional().default('own'),
    sort: z.enum(['created_desc', 'start_asc', 'start_desc']).optional().default('created_desc'),
  })
  .refine(
    (data) =>
      data.dateFrom === undefined ||
      data.dateTo === undefined ||
      data.dateFrom <= data.dateTo,
    { message: 'Дата начала не может быть позже даты окончания', path: ['dateTo'] }
  );

export const cancelBookingSchema = z.object({
  reason: z
    .string()
    .trim()
    .max(500, 'Причина не должна превышать 500 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
    .optional(),
});

export const updateBookingStatusSchema = z.object({
  status: z.enum(['COMPLETED', 'CANCELLED'], {
    errorMap: () => ({ message: 'Администратор может установить статус COMPLETED или CANCELLED' }),
  }),
  reason: z
    .string()
    .trim()
    .max(500, 'Причина не должна превышать 500 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
    .optional(),
});
