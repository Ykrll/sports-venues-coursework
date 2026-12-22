import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../../src/lib/prisma';
import { authHeader, getApp, setupFixtures, TEST_PASSWORD, type TestUsers } from '../helpers/fixtures';

let users: TestUsers;
const app = () => getApp();

beforeAll(async () => {
  users = await setupFixtures();
});

describe('POST /api/auth/register', () => {
  it('регистрирует нового пользователя и возвращает user + token', async () => {
    const response = await request(app()).post('/api/auth/register').send({
      email: 'New.User@Example.com',
      password: 'Password123',
      name: 'Новый игрок',
      phone: '+375 (29) 123-45-67',
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.token).toEqual(expect.any(String));
    expect(response.body.data.user).toMatchObject({
      email: 'new.user@example.com',
      name: 'Новый игрок',
      role: 'USER',
    });
    expect(response.body.data.user).not.toHaveProperty('password');

    const stored = await prisma.user.findUnique({
      where: { email: 'new.user@example.com' },
    });
    expect(stored?.password).not.toBe('Password123');
  });

  it('возвращает 409 EMAIL_TAKEN при повторной регистрации', async () => {
    const response = await request(app()).post('/api/auth/register').send({
      email: users.user.email,
      password: 'Password123',
      name: 'Дубликат',
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      success: false,
      error: { code: 'EMAIL_TAKEN' },
    });
  });

  it('возвращает 400 VALIDATION_ERROR с деталями для слабого пароля и неверного email', async () => {
    const response = await request(app()).post('/api/auth/register').send({
      email: 'not-an-email',
      password: 'short',
      name: 'А',
    });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'email' }),
        expect.objectContaining({ field: 'password' }),
        expect.objectContaining({ field: 'name' }),
      ])
    );
  });

  it('требует цифру и букву в пароле', async () => {
    const noDigit = await request(app()).post('/api/auth/register').send({
      email: 'a@example.com',
      password: 'onlyletters',
      name: 'Игрок',
    });
    expect(noDigit.status).toBe(400);

    const noLetter = await request(app()).post('/api/auth/register').send({
      email: 'b@example.com',
      password: '12345678',
      name: 'Игрок',
    });
    expect(noLetter.status).toBe(400);
  });
});

describe('POST /api/auth/login', () => {
  it('выполняет вход и возвращает JWT', async () => {
    const response = await request(app())
      .post('/api/auth/login')
      .send({ email: users.user.email, password: TEST_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.user.email).toBe(users.user.email);
    expect(response.body.data.token).toEqual(expect.any(String));
  });

  it('возвращает 401 при неверном пароле и неизвестном email', async () => {
    const wrongPassword = await request(app())
      .post('/api/auth/login')
      .send({ email: users.user.email, password: 'wrong-password-1' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('UNAUTHORIZED');

    const unknown = await request(app())
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: TEST_PASSWORD });
    expect(unknown.status).toBe(401);
  });
});

describe('Профиль /api/auth/me и смена пароля', () => {
  it('возвращает 401 без токена и 200 с токеном', async () => {
    const withoutToken = await request(app()).get('/api/auth/me');
    expect(withoutToken.status).toBe(401);
    expect(withoutToken.body.error.code).toBe('UNAUTHORIZED');

    const withToken = await request(app()).get('/api/auth/me').set(authHeader(users.user.token));
    expect(withToken.status).toBe(200);
    expect(withToken.body.data).toMatchObject({ id: users.user.id, role: 'USER' });
  });

  it('отклоняет недействительный токен', async () => {
    const response = await request(app()).get('/api/auth/me').set(authHeader('invalid.token.value'));
    expect(response.status).toBe(401);
  });

  it('обновляет имя и телефон, допускает очистку телефона', async () => {
    const updated = await request(app())
      .patch('/api/auth/me')
      .set(authHeader(users.user2.token))
      .send({ name: 'Обновлённое имя', phone: '+375291112233' });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      name: 'Обновлённое имя',
      phone: '+375291112233',
    });

    const cleared = await request(app())
      .patch('/api/auth/me')
      .set(authHeader(users.user2.token))
      .send({ phone: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.phone).toBeNull();
  });

  it('возвращает 400 при пустом теле обновления профиля', async () => {
    const response = await request(app())
      .patch('/api/auth/me')
      .set(authHeader(users.user2.token))
      .send({});
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('меняет пароль и позволяет войти с новым', async () => {
    const register = await request(app()).post('/api/auth/register').send({
      email: 'password.change@example.com',
      password: 'OldPassword1',
      name: 'Смена пароля',
    });
    const token = register.body.data.token as string;

    const wrongCurrent = await request(app())
      .patch('/api/auth/password')
      .set(authHeader(token))
      .send({ currentPassword: 'WrongPassword1', newPassword: 'NewPassword2' });
    expect(wrongCurrent.status).toBe(400);
    expect(wrongCurrent.body.error.code).toBe('INVALID_CURRENT_PASSWORD');

    const samePassword = await request(app())
      .patch('/api/auth/password')
      .set(authHeader(token))
      .send({ currentPassword: 'OldPassword1', newPassword: 'OldPassword1' });
    expect(samePassword.status).toBe(400);
    expect(samePassword.body.error.code).toBe('PASSWORD_NOT_CHANGED');

    const success = await request(app())
      .patch('/api/auth/password')
      .set(authHeader(token))
      .send({ currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });
    expect(success.status).toBe(200);

    const oldLogin = await request(app())
      .post('/api/auth/login')
      .send({ email: 'password.change@example.com', password: 'OldPassword1' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app())
      .post('/api/auth/login')
      .send({ email: 'password.change@example.com', password: 'NewPassword2' });
    expect(newLogin.status).toBe(200);
  });
});
