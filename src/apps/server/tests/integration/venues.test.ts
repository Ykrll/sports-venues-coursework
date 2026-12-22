import { beforeAll, describe, expect, it } from 'vitest';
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

let users: TestUsers;
const app = () => getApp();

beforeAll(async () => {
  users = await setupFixtures();
  await createVenue({
    name: 'Футбольное поле',
    type: 'FOOTBALL',
    pricePerHour: 50,
    description: 'Большое поле',
  });
  await createVenue({
    name: 'Теннисный корт',
    type: 'TENNIS',
    pricePerHour: 30,
    description: 'Крытый корт',
    isActive: false,
  });
  await createVenue({
    name: 'Баскетбольная арена',
    type: 'BASKETBALL',
    pricePerHour: 40,
    description: 'Крытая арена',
  });
});

describe('GET /api/venues', () => {
  it('возвращает только активные площадки с пагинацией', async () => {
    const response = await request(app()).get('/api/venues');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.pagination).toMatchObject({
      page: 1,
      limit: 10,
      total: 2,
      totalPages: 1,
    });
    expect(response.body.data.items).toHaveLength(2);
    expect(response.body.data.items.every((item: any) => item.isActive)).toBe(true);
  });

  it('фильтрует по типу, цене и поиску', async () => {
    const byType = await request(app()).get('/api/venues?type=TENNIS');
    expect(byType.body.data.items).toHaveLength(0);

    const search = await request(app()).get('/api/venues?search=арена');
    expect(search.body.data.items).toHaveLength(1);
    expect(search.body.data.items[0].name).toBe('Баскетбольная арена');

    const price = await request(app()).get('/api/venues?minPrice=45&maxPrice=60');
    expect(price.body.data.items).toHaveLength(1);
    expect(price.body.data.items[0].name).toBe('Футбольное поле');
  });

  it('сортирует по цене и названию', async () => {
    const asc = await request(app()).get('/api/venues?sort=price_asc');
    expect(asc.body.data.items.map((item: any) => item.pricePerHour)).toEqual([40, 50]);

    const desc = await request(app()).get('/api/venues?sort=price_desc');
    expect(desc.body.data.items.map((item: any) => item.pricePerHour)).toEqual([50, 40]);
  });

  it('возвращает 400 при некорректных параметрах пагинации и цены', async () => {
    const badPage = await request(app()).get('/api/venues?page=0');
    expect(badPage.status).toBe(400);
    expect(badPage.body.error.code).toBe('VALIDATION_ERROR');

    const badPriceRange = await request(app()).get('/api/venues?minPrice=100&maxPrice=10');
    expect(badPriceRange.status).toBe(400);
  });

  it('показывает неактивные площадки только администратору', async () => {
    const asUser = await request(app())
      .get('/api/venues?includeInactive=true')
      .set(authHeader(users.user.token));
    expect(asUser.status).toBe(403);

    const asAdmin = await request(app())
      .get('/api/venues?includeInactive=true')
      .set(authHeader(users.admin.token));
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.items).toHaveLength(3);
  });
});

describe('GET /api/venues/:id', () => {
  it('возвращает площадку по id и 404 для несуществующей', async () => {
    const list = await request(app()).get('/api/venues?search=Футбольное');
    const venue = list.body.data.items[0];

    const response = await request(app()).get(`/api/venues/${venue.id}`);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      id: venue.id,
      name: 'Футбольное поле',
      averageRating: 0,
      reviewCount: 0,
    });

    const missing = await request(app()).get('/api/venues/00000000-0000-4000-8000-000000000000');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const invalid = await request(app()).get('/api/venues/not-a-uuid');
    expect(invalid.status).toBe(400);
  });

  it('скрывает неактивную площадку от обычных пользователей', async () => {
    const hidden = await prisma.venue.findFirstOrThrow({ where: { isActive: false } });

    const asUser = await request(app()).get(`/api/venues/${hidden.id}`);
    expect(asUser.status).toBe(404);

    const asAdmin = await request(app())
      .get(`/api/venues/${hidden.id}?includeInactive=true`)
      .set(authHeader(users.admin.token));
    expect(asAdmin.status).toBe(200);

    const asAdminWithoutFlag = await request(app())
      .get(`/api/venues/${hidden.id}`)
      .set(authHeader(users.admin.token));
    expect(asAdminWithoutFlag.status).toBe(404);
  });
});

describe('Управление площадками (ADMIN)', () => {
  it('запрещает создание без авторизации и обычному пользователю', async () => {
    const payload = {
      name: 'Новая площадка',
      type: 'VOLLEYBALL',
      address: 'г. Минск, ул. Новая, 5',
      pricePerHour: 35,
    };

    const unauth = await request(app()).post('/api/venues').send(payload);
    expect(unauth.status).toBe(401);

    const asUser = await request(app())
      .post('/api/venues')
      .set(authHeader(users.user.token))
      .send(payload);
    expect(asUser.status).toBe(403);
  });

  it('создаёт, обновляет и удаляет площадку без бронирований', async () => {
    const created = await request(app())
      .post('/api/venues')
      .set(authHeader(users.admin.token))
      .send({
        name: 'Волейбольная площадка',
        type: 'VOLLEYBALL',
        address: 'г. Минск, ул. Новая, 5',
        description: 'Песчаная площадка',
        pricePerHour: 35,
        amenities: ['Душ', 'Освещение'],
      });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'Волейбольная площадка',
      type: 'VOLLEYBALL',
      pricePerHour: 35,
      amenities: ['Душ', 'Освещение'],
      isActive: true,
    });

    const id = created.body.data.id as string;
    const updated = await request(app())
      .patch(`/api/venues/${id}`)
      .set(authHeader(users.admin.token))
      .send({ name: 'Волейбольная площадка № 2', pricePerHour: 37.5, isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      name: 'Волейбольная площадка № 2',
      pricePerHour: 37.5,
      isActive: false,
    });

    const removed = await request(app())
      .delete(`/api/venues/${id}`)
      .set(authHeader(users.admin.token));
    expect(removed.status).toBe(200);
    expect(removed.body.data.message).toContain('удалена');

    const missing = await prisma.venue.findUnique({ where: { id } });
    expect(missing).toBeNull();
  });

  it('валидирует поля при создании площадки', async () => {
    const response = await request(app())
      .post('/api/venues')
      .set(authHeader(users.admin.token))
      .send({ name: 'X', type: 'UNKNOWN', address: '', pricePerHour: -10, imageUrl: 'ftp://bad' });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const fields = response.body.error.details.map((detail: any) => detail.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'type', 'address', 'pricePerHour', 'imageUrl']));
  });

  it('не позволяет удалить площадку с бронированиями', async () => {
    const venue = await createVenue({ name: 'Площадка с бронью' });
    const slot = await createSlot(venue.id, futureDate(5, 10), 1, 'BOOKED');
    await prisma.booking.create({
      data: {
        userId: users.user.id,
        slotId: slot.id,
        status: 'PENDING',
        basePrice: 40,
        discountPercent: 0,
        totalPrice: 40,
      },
    });

    const response = await request(app())
      .delete(`/api/venues/${venue.id}`)
      .set(authHeader(users.admin.token));
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('VENUE_HAS_BOOKINGS');
  });

  it('сбрасывает кэш списка после изменения площадки', async () => {
    const created = await request(app())
      .post('/api/venues')
      .set(authHeader(users.admin.token))
      .send({
        name: 'Кэш-площадка',
        type: 'BADMINTON',
        address: 'г. Минск, ул. Кэш, 1',
        pricePerHour: 20,
      });
    const id = created.body.data.id as string;

    const cachedList = await request(app()).get('/api/venues?search=Кэш-площадка');
    expect(cachedList.body.data.items[0].name).toBe('Кэш-площадка');

    await request(app())
      .patch(`/api/venues/${id}`)
      .set(authHeader(users.admin.token))
      .send({ name: 'Кэш-площадка обновлённая' });

    const freshList = await request(app()).get('/api/venues?search=Кэш-площадка');
    expect(freshList.body.data.items[0].name).toBe('Кэш-площадка обновлённая');

    await request(app()).delete(`/api/venues/${id}`).set(authHeader(users.admin.token));
  });
});
