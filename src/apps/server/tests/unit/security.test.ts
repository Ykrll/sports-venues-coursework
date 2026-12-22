import { describe, expect, it } from 'vitest';
import { comparePassword, hashPassword } from '../../src/utils/password';
import { signToken, verifyToken } from '../../src/utils/jwt';
import { ApiError, badRequest, conflict, forbidden, notFound, unauthorized } from '../../src/utils/errors';
import { buildPagination } from '../../src/utils/response';

describe('password: хеширование и проверка', () => {
  it('хеширует пароль и подтверждает совпадение', async () => {
    const hash = await hashPassword('password123');
    expect(hash).not.toBe('password123');
    await expect(comparePassword('password123', hash)).resolves.toBe(true);
    await expect(comparePassword('wrong-password1', hash)).resolves.toBe(false);
  });
});

describe('jwt: подпись и проверка токена', () => {
  it('кодирует и декодирует полезную нагрузку', () => {
    const token = signToken({
      userId: '00000000-0000-4000-8000-000000000001',
      email: 'user@test.local',
      role: 'USER',
    });
    const payload = verifyToken(token);
    expect(payload.userId).toBe('00000000-0000-4000-8000-000000000001');
    expect(payload.email).toBe('user@test.local');
    expect(payload.role).toBe('USER');
  });

  it('отклоняет повреждённый токен', () => {
    expect(() => verifyToken('not-a-valid-token')).toThrow();
  });
});

describe('errors: фабрики ошибок API', () => {
  it('создают ApiError с корректными статусами и кодами', () => {
    expect(badRequest('x', 'BAD')).toMatchObject({ status: 400, code: 'BAD', message: 'x' });
    expect(unauthorized()).toMatchObject({ status: 401, code: 'UNAUTHORIZED' });
    expect(forbidden()).toMatchObject({ status: 403, code: 'FORBIDDEN' });
    expect(notFound()).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(conflict('занято', 'SLOT_BUSY')).toMatchObject({
      status: 409,
      code: 'SLOT_BUSY',
      message: 'занято',
    });
    expect(badRequest('x')).toBeInstanceOf(ApiError);
  });
});

describe('response: пагинация', () => {
  it('рассчитывает общее количество страниц', () => {
    expect(buildPagination(1, 10, 25)).toEqual({ page: 1, limit: 10, total: 25, totalPages: 3 });
    expect(buildPagination(2, 5, 6)).toEqual({ page: 2, limit: 5, total: 6, totalPages: 2 });
    expect(buildPagination(1, 10, 0)).toEqual({ page: 1, limit: 10, total: 0, totalPages: 1 });
  });
});
