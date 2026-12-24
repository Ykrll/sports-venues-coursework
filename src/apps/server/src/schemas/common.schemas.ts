import { z } from 'zod';

export const uuidSchema = z.string().uuid('Некорректный идентификатор');

export const NO_NULL_BYTE_MESSAGE = 'Текст содержит недопустимый управляющий символ';
export const noNullByte = (value: string): boolean => !value.includes('\u0000');

export const idParamsSchema = z.object({
  id: uuidSchema,
});

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Дата должна быть в формате ГГГГ-ММ-ДД')
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`)), 'Некорректная дата');

export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Время должно быть в формате ЧЧ:ММ');

export const emailSchema = z
  .string({ required_error: 'Укажите email' })
  .trim()
  .toLowerCase()
  .email('Некорректный email');

export const passwordSchema = z
  .string({ required_error: 'Укажите пароль' })
  .min(8, 'Пароль должен содержать минимум 8 символов')
  .max(72, 'Пароль не должен превышать 72 символа')
  .regex(/[A-Za-zА-Яа-я]/, 'Пароль должен содержать хотя бы одну букву')
  .regex(/\d/, 'Пароль должен содержать хотя бы одну цифру');

export const optionalNumberQuery = z.preprocess(
  (value) => (value === '' || value === undefined || value === null ? undefined : Number(value)),
  z.number().finite('Некорректное числовое значение').optional()
);

export const optionalBooleanQuery = z.preprocess((value) => {
  if (value === '' || value === undefined || value === null) {
    return undefined;
  }
  if (value === true || value === 'true' || value === '1') {
    return true;
  }
  if (value === false || value === 'false' || value === '0') {
    return false;
  }
  return value;
}, z.boolean({ invalid_type_error: 'Ожидалось значение true или false' }).optional());

export const paginationQuerySchema = z.object({
  page: z.coerce
    .number({ invalid_type_error: 'Некорректный номер страницы' })
    .int('Номер страницы должен быть целым')
    .min(1, 'Номер страницы должен быть не меньше 1')
    .max(10000, 'Номер страницы слишком большой')
    .default(1),
  limit: z.coerce
    .number({ invalid_type_error: 'Некорректный размер страницы' })
    .int('Размер страницы должен быть целым')
    .min(1, 'Размер страницы должен быть не меньше 1')
    .max(100, 'Размер страницы не должен превышать 100')
    .default(10),
});
