import { z } from 'zod';
import {
  dateOnlySchema,
  paginationQuerySchema,
  timeSchema,
  uuidSchema,
} from './common.schemas';

const isoDateTimeSchema = z
  .string({ required_error: 'Укажите дату и время' })
  .datetime({ offset: true, message: 'Дата и время должны быть в формате ISO 8601' });

export const createSlotSchema = z
  .object({
    venueId: uuidSchema,
    startTime: isoDateTimeSchema,
    endTime: isoDateTimeSchema,
    status: z.enum(['AVAILABLE', 'BLOCKED']).optional().default('AVAILABLE'),
  })
  .refine((data) => new Date(data.endTime).getTime() > new Date(data.startTime).getTime(), {
    message: 'Время окончания должно быть позже времени начала',
    path: ['endTime'],
  });

export const updateSlotSchema = z
  .object({
    startTime: isoDateTimeSchema.optional(),
    endTime: isoDateTimeSchema.optional(),
    status: z.enum(['AVAILABLE', 'BLOCKED']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Укажите хотя бы одно поле для изменения',
  });

export const bulkCreateSlotsSchema = z
  .object({
    venueId: uuidSchema,
    dateFrom: dateOnlySchema,
    dateTo: dateOnlySchema,
    dailyStart: timeSchema,
    dailyEnd: timeSchema,
    durationMinutes: z.coerce
      .number({ invalid_type_error: 'Длительность должна быть числом' })
      .int('Длительность должна быть целым числом минут')
      .min(15, 'Минимальная длительность слота — 15 минут')
      .max(720, 'Максимальная длительность слота — 720 минут')
      .default(60),
  })
  .refine((data) => data.dateFrom <= data.dateTo, {
    message: 'Дата начала периода не может быть позже даты окончания',
    path: ['dateTo'],
  })
  .refine((data) => data.dailyStart < data.dailyEnd, {
    message: 'Время окончания дня должно быть позже времени начала',
    path: ['dailyEnd'],
  })
  .refine(
    (data) => {
      const days =
        (Date.parse(`${data.dateTo}T00:00:00.000Z`) -
          Date.parse(`${data.dateFrom}T00:00:00.000Z`)) /
        (24 * 60 * 60 * 1000);
      return days <= 31;
    },
    { message: 'За один раз можно создать слоты не более чем на 31 день', path: ['dateTo'] }
  );

export const listSlotsQuerySchema = paginationQuerySchema
  .extend({
    venueId: uuidSchema.optional(),
    date: dateOnlySchema.optional(),
    dateFrom: dateOnlySchema.optional(),
    dateTo: dateOnlySchema.optional(),
    status: z.enum(['AVAILABLE', 'BOOKED', 'BLOCKED']).optional(),
    sort: z.enum(['start_asc', 'start_desc']).optional().default('start_asc'),
  })
  .refine(
    (data) =>
      data.dateFrom === undefined ||
      data.dateTo === undefined ||
      data.dateFrom <= data.dateTo,
    { message: 'Дата начала не может быть позже даты окончания', path: ['dateTo'] }
  );
