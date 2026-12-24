import { describe, expect, it } from 'vitest';
import {
  loginSchema,
  passwordSchema,
  profileSchema,
  registerSchema,
  venueFormSchema,
  zodToFieldErrors,
} from './validation';

describe('loginSchema', () => {
  it('принимает корректные данные', () => {
    const result = loginSchema.safeParse({ email: ' user@example.com ', password: 'secret' });
    expect(result.success).toBe(true);
  });

  it('отклоняет некорректный email и пустой пароль', () => {
    const result = loginSchema.safeParse({ email: 'invalid', password: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(zodToFieldErrors(result.error)).toEqual({
        email: 'Некорректный email',
        password: 'Укажите пароль',
      });
    }
  });
});

describe('registerSchema', () => {
  const valid = {
    name: 'Иван',
    email: 'ivan@example.com',
    phone: '+375 (29) 123-45-67',
    password: 'Password1',
    confirmPassword: 'Password1',
  };

  it('принимает корректную регистрацию с пустым телефоном', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true);
    expect(registerSchema.safeParse({ ...valid, phone: '' }).success).toBe(true);
  });

  it('требует совпадения паролей', () => {
    const result = registerSchema.safeParse({ ...valid, confirmPassword: 'Password2' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(zodToFieldErrors(result.error)).toEqual({ confirmPassword: 'Пароли не совпадают' });
    }
  });

  it('проверяет сложность пароля', () => {
    const short = registerSchema.safeParse({ ...valid, password: 'Ab1', confirmPassword: 'Ab1' });
    expect(short.success).toBe(false);

    const noDigit = registerSchema.safeParse({
      ...valid,
      password: 'OnlyLetters',
      confirmPassword: 'OnlyLetters',
    });
    expect(noDigit.success).toBe(false);
    if (!noDigit.success) {
      expect(zodToFieldErrors(noDigit.error).password).toContain('цифру');
    }

    const noLetter = registerSchema.safeParse({
      ...valid,
      password: '12345678',
      confirmPassword: '12345678',
    });
    expect(noLetter.success).toBe(false);
    if (!noLetter.success) {
      expect(zodToFieldErrors(noLetter.error).password).toContain('букву');
    }
  });

  it('проверяет имя и формат телефона', () => {
    const result = registerSchema.safeParse({
      ...valid,
      name: 'И',
      phone: 'телефон!',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = zodToFieldErrors(result.error);
      expect(errors.name).toContain('минимум 2');
      expect(errors.phone).toContain('формат');
    }
  });
});

describe('profileSchema и passwordSchema', () => {
  it('валидирует профиль', () => {
    expect(profileSchema.safeParse({ name: 'Иван', phone: '' }).success).toBe(true);
    expect(profileSchema.safeParse({ name: 'И', phone: '+375291112233' }).success).toBe(false);
    expect(profileSchema.safeParse({ name: 'Иван', phone: 'abc' }).success).toBe(false);
  });

  it('валидирует смену пароля', () => {
    expect(
      passwordSchema.safeParse({
        currentPassword: 'OldPassword1',
        newPassword: 'NewPassword2',
        confirmPassword: 'NewPassword2',
      }).success
    ).toBe(true);

    const mismatch = passwordSchema.safeParse({
      currentPassword: 'OldPassword1',
      newPassword: 'NewPassword2',
      confirmPassword: 'Different3',
    });
    expect(mismatch.success).toBe(false);

    const emptyCurrent = passwordSchema.safeParse({
      currentPassword: '',
      newPassword: 'NewPassword2',
      confirmPassword: 'NewPassword2',
    });
    expect(emptyCurrent.success).toBe(false);
  });
});

describe('venueFormSchema', () => {
  const valid = {
    name: 'Футбольное поле',
    type: 'FOOTBALL',
    address: 'г. Минск, ул. Спортивная, 1',
    description: 'Описание',
    pricePerHour: 40,
    imageUrl: '/images/football.svg',
    amenities: 'Душ, Раздевалка',
    isActive: true,
  };

  it('принимает корректную форму площадки', () => {
    expect(venueFormSchema.safeParse(valid).success).toBe(true);
    expect(venueFormSchema.safeParse({ ...valid, imageUrl: 'https://example.com/a.jpg' }).success).toBe(
      true
    );
    expect(venueFormSchema.safeParse({ ...valid, imageUrl: '' }).success).toBe(true);
  });

  it('собирает ошибки по полям', () => {
    const result = venueFormSchema.safeParse({
      ...valid,
      name: 'X',
      type: 'UNKNOWN',
      address: '',
      pricePerHour: 0,
      imageUrl: 'ftp://example.com/a.jpg',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = zodToFieldErrors(result.error);
      expect(errors.name).toContain('минимум 2');
      expect(errors.address).toContain('минимум 3');
      expect(errors.pricePerHour).toContain('больше нуля');
      expect(errors.imageUrl).toContain('/ или http');
      expect(errors.type).toBeTruthy();
    }

    const nullByte = venueFormSchema.safeParse({ ...valid, imageUrl: '/images/a\u0000.svg' });
    expect(nullByte.success).toBe(false);
    if (!nullByte.success) {
      expect(zodToFieldErrors(nullByte.error).imageUrl).toContain('недопустимый');
    }
  });

  it('сохраняет только первое сообщение для каждого поля', () => {
    const result = registerSchema.safeParse({
      name: '',
      email: '',
      phone: '!'.repeat(30),
      password: '1',
      confirmPassword: '',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errors = zodToFieldErrors(result.error);
      expect(Object.keys(errors).sort()).toEqual(
        ['confirmPassword', 'email', 'name', 'password', 'phone'].sort()
      );
    }
  });
});
