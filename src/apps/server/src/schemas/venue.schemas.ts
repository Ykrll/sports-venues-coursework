import { z } from 'zod';
import {
  NO_NULL_BYTE_MESSAGE,
  noNullByte,
  optionalBooleanQuery,
  optionalNumberQuery,
  paginationQuerySchema,
} from './common.schemas';

export const venueTypeSchema = z.enum(
  ['FOOTBALL', 'BASKETBALL', 'TENNIS', 'VOLLEYBALL', 'BADMINTON', 'TABLE_TENNIS', 'OTHER'],
  { errorMap: () => ({ message: 'Недопустимый тип площадки' }) }
);

const optionalImageUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .max(500, 'Ссылка на изображение слишком длинная')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
    .refine(
      (value) => value.startsWith('/') || /^https?:\/\//.test(value),
      'Ссылка должна начинаться с / или http(s)://'
    )
    .optional()
);

const optionalDescription = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .max(2000, 'Описание не должно превышать 2000 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
    .optional()
);

export const createVenueSchema = z.object({
  name: z
    .string({ required_error: 'Укажите название площадки' })
    .trim()
    .min(2, 'Название должно содержать минимум 2 символа')
    .max(120, 'Название не должно превышать 120 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE),
  type: venueTypeSchema,
  address: z
    .string({ required_error: 'Укажите адрес' })
    .trim()
    .min(3, 'Адрес должен содержать минимум 3 символа')
    .max(200, 'Адрес не должен превышать 200 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE),
  description: optionalDescription,
  pricePerHour: z
    .number({ required_error: 'Укажите цену за час', invalid_type_error: 'Цена должна быть числом' })
    .positive('Цена должна быть больше нуля')
    .max(100000, 'Слишком большая цена'),
  imageUrl: optionalImageUrl,
  amenities: z
    .array(z.string().trim().min(1).max(50).refine(noNullByte, NO_NULL_BYTE_MESSAGE))
    .max(30, 'Слишком много удобств')
    .optional()
    .default([]),
  isActive: z.boolean().optional().default(true),
});

export const updateVenueSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Название должно содержать минимум 2 символа')
      .max(120, 'Название не должно превышать 120 символов')
      .optional(),
    type: venueTypeSchema.optional(),
    address: z
      .string()
      .trim()
      .min(3, 'Адрес должен содержать минимум 3 символа')
      .max(200, 'Адрес не должен превышать 200 символов')
      .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
      .optional(),
    description: z
      .union([
        z
          .string()
          .trim()
          .max(2000, 'Описание не должно превышать 2000 символов')
          .refine(noNullByte, NO_NULL_BYTE_MESSAGE),
        z.null(),
      ])
      .optional(),
    pricePerHour: z
      .number({ invalid_type_error: 'Цена должна быть числом' })
      .positive('Цена должна быть больше нуля')
      .max(100000, 'Слишком большая цена')
      .optional(),
    imageUrl: z
      .union([
        z
          .string()
          .trim()
          .max(500, 'Ссылка на изображение слишком длинная')
          .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
          .refine(
            (value) => value.startsWith('/') || /^https?:\/\//.test(value),
            'Ссылка должна начинаться с / или http(s)://'
          ),
        z.null(),
      ])
      .optional(),
    amenities: z
      .array(z.string().trim().min(1).max(50).refine(noNullByte, NO_NULL_BYTE_MESSAGE))
      .max(30, 'Слишком много удобств')
      .optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Укажите хотя бы одно поле для изменения',
  });

export const listVenuesQuerySchema = paginationQuerySchema
  .extend({
    search: z
      .string()
      .trim()
      .max(100, 'Поисковая строка слишком длинная')
      .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
      .optional(),
    type: venueTypeSchema.optional(),
    minPrice: optionalNumberQuery,
    maxPrice: optionalNumberQuery,
    sort: z
      .enum(['rating_desc', 'price_asc', 'price_desc', 'name_asc', 'newest'])
      .optional()
      .default('rating_desc'),
    includeInactive: optionalBooleanQuery,
  })
  .refine(
    (data) =>
      data.minPrice === undefined || data.maxPrice === undefined || data.minPrice <= data.maxPrice,
    { message: 'Минимальная цена не может быть больше максимальной', path: ['minPrice'] }
  );
