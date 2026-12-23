import { z } from 'zod';
import {
  NO_NULL_BYTE_MESSAGE,
  emailSchema,
  noNullByte,
  passwordSchema,
} from './common.schemas';

const optionalPhone = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z
    .string()
    .trim()
    .max(20, 'Телефон не должен превышать 20 символов')
    .regex(/^[+\d\s()-]+$/, 'Некорректный формат телефона')
    .optional()
);

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z
    .string({ required_error: 'Укажите имя' })
    .trim()
    .min(2, 'Имя должно содержать минимум 2 символа')
    .max(100, 'Имя не должно превышать 100 символов')
    .refine(noNullByte, NO_NULL_BYTE_MESSAGE),
  phone: optionalPhone,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ required_error: 'Укажите пароль' }).min(1, 'Укажите пароль'),
});

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Имя должно содержать минимум 2 символа')
      .max(100, 'Имя не должно превышать 100 символов')
      .refine(noNullByte, NO_NULL_BYTE_MESSAGE)
      .optional(),
    phone: z
      .union([
        z
          .string()
          .trim()
          .max(20, 'Телефон не должен превышать 20 символов')
          .regex(/^[+\d\s()-]+$/, 'Некорректный формат телефона'),
        z.null(),
      ])
      .optional(),
  })
  .refine((data) => data.name !== undefined || data.phone !== undefined, {
    message: 'Укажите хотя бы одно поле для изменения',
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string({ required_error: 'Укажите текущий пароль' }).min(1, 'Укажите текущий пароль'),
  newPassword: passwordSchema,
});
