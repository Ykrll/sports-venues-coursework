import { beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../../src/lib/prisma';
import {
  authHeader,
  createSlot,
  createVenue,
  futureDate,
  getApp,
  setupFixtures,
  type TestUsers,
} from '../helpers/fixtures';

const DAY = 24 * 60 * 60 * 1000;
const app = () => getApp();

let users: TestUsers;
let venueId: string;

beforeEach(async () => {
  users = await setupFixtures();
  const venue = await createVenue({ name: 'Площадка для абонементов', pricePerHour: 40 });
  venueId = venue.id;
});

describe('Абонементы пользователя', () => {
  it('требует авторизацию и изначально возвращает пустой список', async () => {
    const unauth = await request(app()).get('/api/subscriptions/my');
    expect(unauth.status).toBe(401);

    const my = await request(app())
      .get('/api/subscriptions/my')
      .set(authHeader(users.user.token));
    expect(my.status).toBe(200);
    expect(my.body.data).toEqual({
      items: [],
      active: null,
      plans: [
        { type: 'MONTHLY', discount: 10, price: 29, days: 30 },
        { type: 'YEARLY', discount: 20, price: 199, days: 365 },
      ],
    });
  });

  it('оформляет месячный абонемент со скидкой 10 % на 30 дней', async () => {
    const before = Date.now();
    const created = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({ type: 'MONTHLY' });

    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      userId: users.user.id,
      type: 'MONTHLY',
      discount: 10,
      price: 29,
      isActive: true,
      user: { id: users.user.id, email: users.user.email },
    });

    const validFrom = new Date(created.body.data.validFrom).getTime();
    const validUntil = new Date(created.body.data.validUntil).getTime();
    expect(validFrom).toBeGreaterThanOrEqual(before - 1000);
    expect(Math.abs(validUntil - validFrom - 30 * DAY)).toBeLessThan(5000);

    const my = await request(app())
      .get('/api/subscriptions/my')
      .set(authHeader(users.user.token));
    expect(my.body.data.items).toHaveLength(1);
    expect(my.body.data.active.id).toBe(created.body.data.id);
    expect(my.body.data.active.discount).toBe(10);
    expect(my.body.data.active.price).toBe(29);
    expect(my.body.data.plans).toHaveLength(2);
  });

  it('годовой абонемент даёт 20 % и заменяет предыдущий активный абонемент', async () => {
    const monthly = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({ type: 'MONTHLY' });
    expect(monthly.status).toBe(201);

    const yearly = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({ type: 'YEARLY' });
    expect(yearly.status).toBe(201);
    expect(yearly.body.data).toMatchObject({
      type: 'YEARLY',
      discount: 20,
      price: 199,
      isActive: true,
    });

    const validFrom = new Date(yearly.body.data.validFrom).getTime();
    const validUntil = new Date(yearly.body.data.validUntil).getTime();
    expect(Math.abs(validUntil - validFrom - 365 * DAY)).toBeLessThan(5000);

    const my = await request(app())
      .get('/api/subscriptions/my')
      .set(authHeader(users.user.token));
    expect(my.body.data.items).toHaveLength(2);
    expect(my.body.data.active.id).toBe(yearly.body.data.id);
    expect(my.body.data.active.type).toBe('YEARLY');
    expect(my.body.data.items.filter((item: any) => item.isActive)).toHaveLength(1);

    const activeInDb = await prisma.subscription.findMany({
      where: { userId: users.user.id, isActive: true },
    });
    expect(activeInDb).toHaveLength(1);
    expect(activeInDb[0].type).toBe('YEARLY');

    const invalidType = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({ type: 'WEEKLY' });
    expect(invalidType.status).toBe(400);
    expect(invalidType.body.error.code).toBe('VALIDATION_ERROR');

    const missingType = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({});
    expect(missingType.status).toBe(400);

    const unauth = await request(app()).post('/api/subscriptions').send({ type: 'MONTHLY' });
    expect(unauth.status).toBe(401);
  });

  it('применяет скидку абонемента к брони и игнорирует истёкший абонемент', async () => {
    const yearly = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({ type: 'YEARLY' });
    expect(yearly.status).toBe(201);

    const slot1 = await createSlot(venueId, futureDate(40, 10));
    const bookingWithDiscount = await request(app())
      .post('/api/bookings')
      .set(authHeader(users.user.token))
      .send({ slotId: slot1.id });
    expect(bookingWithDiscount.status).toBe(201);
    expect(bookingWithDiscount.body.data).toMatchObject({
      basePrice: 40,
      discountPercent: 20,
      totalPrice: 32,
    });

    await prisma.subscription.update({
      where: { id: yearly.body.data.id },
      data: {
        validFrom: new Date(Date.now() - 10 * DAY),
        validUntil: new Date(Date.now() - DAY),
      },
    });

    const myAfterExpiry = await request(app())
      .get('/api/subscriptions/my')
      .set(authHeader(users.user.token));
    expect(myAfterExpiry.body.data.active).toBeNull();
    expect(myAfterExpiry.body.data.items[0].isActive).toBe(false);

    const slot2 = await createSlot(venueId, futureDate(41, 10));
    const bookingWithoutDiscount = await request(app())
      .post('/api/bookings')
      .set(authHeader(users.user.token))
      .send({ slotId: slot2.id });
    expect(bookingWithoutDiscount.status).toBe(201);
    expect(bookingWithoutDiscount.body.data).toMatchObject({
      basePrice: 40,
      discountPercent: 0,
      totalPrice: 40,
    });
  });
});

describe('GET /api/subscriptions (ADMIN)', () => {
  it('показывает все абонементы только администратору с пагинацией', async () => {
    await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user.token))
      .send({ type: 'MONTHLY' });
    await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user2.token))
      .send({ type: 'YEARLY' });

    const asUser = await request(app())
      .get('/api/subscriptions')
      .set(authHeader(users.user.token));
    expect(asUser.status).toBe(403);
    expect(asUser.body.error.code).toBe('FORBIDDEN');

    const unauth = await request(app()).get('/api/subscriptions');
    expect(unauth.status).toBe(401);

    const firstPage = await request(app())
      .get('/api/subscriptions?limit=1&page=1')
      .set(authHeader(users.admin.token));
    expect(firstPage.status).toBe(200);
    expect(firstPage.body.data.items).toHaveLength(1);
    expect(firstPage.body.data.pagination).toEqual({
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2,
    });
    expect(firstPage.body.data.items[0].user.email).toEqual(expect.any(String));

    const secondPage = await request(app())
      .get('/api/subscriptions?limit=1&page=2')
      .set(authHeader(users.admin.token));
    expect(secondPage.body.data.items).toHaveLength(1);
    expect(secondPage.body.data.items[0].id).not.toBe(firstPage.body.data.items[0].id);

    const invalidPage = await request(app())
      .get('/api/subscriptions?page=0')
      .set(authHeader(users.admin.token));
    expect(invalidPage.status).toBe(400);
  });
});
