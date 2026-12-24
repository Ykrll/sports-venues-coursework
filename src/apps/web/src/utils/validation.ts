import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Укажите email').email('Некорректный email'),
  password: z.string().min(1, 'Укажите пароль'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Имя должно содержать минимум 2 символа'),
    email: z.string().trim().min(1, 'Укажите email').email('Некорректный email'),
    phone: z
      .string()
      .trim()
      .max(20, 'Телефон не должен превышать 20 символов')
      .refine(
        (value) => value === '' || /^[+\d\s()-]+$/.test(value),
        'Некорректный формат телефона'
      ),
    password: z
      .string()
      .min(8, 'Пароль должен содержать минимум 8 символов')
      .regex(/[A-Za-zА-Яа-я]/, 'Пароль должен содержать хотя бы одну букву')
      .regex(/\d/, 'Пароль должен содержать хотя бы одну цифру'),
    confirmPassword: z.string().min(1, 'Повторите пароль'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Пароли не совпадают',
    path: ['confirmPassword'],
  });

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Имя должно содержать минимум 2 символа'),
  phone: z
    .string()
    .trim()
    .max(20, 'Телефон не должен превышать 20 символов')
    .refine(
      (value) => value === '' || /^[+\d\s()-]+$/.test(value),
      'Некорректный формат телефона'
    ),
});

export const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Укажите текущий пароль'),
    newPassword: z
      .string()
      .min(8, 'Пароль должен содержать минимум 8 символов')
      .regex(/[A-Za-zА-Яа-я]/, 'Пароль должен содержать хотя бы одну букву')
      .regex(/\d/, 'Пароль должен содержать хотя бы одну цифру'),
    confirmPassword: z.string().min(1, 'Повторите новый пароль'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Пароли не совпадают',
    path: ['confirmPassword'],
  });

export const venueFormSchema = z.object({
  name: z.string().trim().min(2, 'Название должно содержать минимум 2 символа'),
  type: z.enum([
    'FOOTBALL',
    'BASKETBALL',
    'TENNIS',
    'VOLLEYBALL',
    'BADMINTON',
    'TABLE_TENNIS',
    'OTHER',
  ]),
  address: z.string().trim().min(3, 'Адрес должен содержать минимум 3 символа'),
  description: z.string().trim().max(2000, 'Описание не должно превышать 2000 символов'),
  pricePerHour: z
    .number({ invalid_type_error: 'Цена должна быть числом' })
    .positive('Цена должна быть больше нуля'),
  imageUrl: z
    .string()
    .trim()
    .max(500, 'Ссылка слишком длинная')
    .refine((value) => !value.includes('\u0000'), 'Ссылка содержит недопустимый символ')
    .refine(
      (value) => value === '' || value.startsWith('/') || /^https?:\/\//.test(value),
      'Ссылка должна начинаться с / или http(s)://'
    ),
  amenities: z.string().trim().max(1000, 'Слишком длинный список удобств'),
  isActive: z.boolean(),
});

export type FieldErrors = Record<string, string>;

export function zodToFieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}
