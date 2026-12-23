import { z } from 'zod';
import {
  NO_NULL_BYTE_MESSAGE,
  noNullByte,
  paginationQuerySchema,
  uuidSchema,
} from './common.schemas';

export const listReviewsQuerySchema = paginationQuerySchema.extend({
  venueId: uuidSchema.optional(),
  userId: uuidSchema.optional(),
  rating: z.coerce
    .number({ invalid_type_error: 'Оценка должна быть числом' })
    .int('Оценка должна быть целым числом')
    .min(1, 'Оценка должна быть от 1 до 5')
    .max(5, 'Оценка должна быть от 1 до 5')
    .optional(),
  sort: z
    .enum(['newest', 'oldest', 'rating_desc', 'rating_asc'])
    .optional()
    .default('newest'),
});

const optionalComment = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .max(2000, 'Комментарий не должен превышать 2000 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
    .optional()
);

export const createReviewSchema = z.object({
  venueId: uuidSchema,
  rating: z.coerce
    .number({ required_error: 'Укажите оценку', invalid_type_error: 'Оценка должна быть числом' })
    .int('Оценка должна быть целым числом')
    .min(1, 'Оценка должна быть от 1 до 5')
    .max(5, 'Оценка должна быть от 1 до 5'),
  comment: optionalComment,
});

export const updateReviewSchema = z
  .object({
    rating: z.coerce
      .number({ invalid_type_error: 'Оценка должна быть числом' })
      .int('Оценка должна быть целым числом')
      .min(1, 'Оценка должна быть от 1 до 5')
      .max(5, 'Оценка должна быть от 1 до 5')
      .optional(),
    comment: z
      .union([
        z
          .string()
          .trim()
          .max(2000, 'Комментарий не должен превышать 2000 символов')
          .refine(noNullByte, NO_NULL_BYTE_MESSAGE),
        z.null(),
      ])
      .optional(),
  })
  .refine((data) => data.rating !== undefined || data.comment !== undefined, {
    message: 'Укажите хотя бы одно поле для изменения',
  });
