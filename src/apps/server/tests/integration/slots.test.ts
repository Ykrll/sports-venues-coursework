import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { prisma } from '../../src/lib/prisma';
import {
  authHeader,
  createSlot,
  createVenue,
  dateOnly,
  futureDate,
  getApp,
  setupFixtures,
  type TestUsers,
} from '../helpers/fixtures';

let users: TestUsers;
let venueId: string;
const app = () => getApp();

beforeAll(async () => {
  users = await setupFixtures();
  const venue = await createVenue({ name: 'Площадка для слотов' });
  venueId = venue.id;
});

describe('GET /api/slots', () => {
  it('фильтрует слоты по площадке, дате и статусу', async () => {
    const day1 = futureDate(10, 10);
    const day2 = futureDate(11, 12);
    await createSlot(venueId, day1, 1, 'AVAILABLE');
    await createSlot(venueId, new Date(day1.getTime() + 2 * 3600 * 1000), 1, 'BLOCKED');
    await createSlot(venueId, day2, 1, 'AVAILABLE');

    const byDate = await request(app()).get(`/api/slots?venueId=${venueId}&date=${dateOnly(day1)}`);
    expect(byDate.status).toBe(200);
    expect(byDate.body.data.items).toHaveLength(2);

    const byStatus = await request(app()).get(`/api/slots?venueId=${venueId}&status=BLOCKED`);
    expect(byStatus.body.data.items).toHaveLength(1);
    expect(byStatus.body.data.items[0].status).toBe('BLOCKED');

    const range = await request(app()).get(
      `/api/slots?venueId=${venueId}&dateFrom=${dateOnly(day1)}&dateTo=${dateOnly(day2)}`
    );
    expect(range.body.data.items).toHaveLength(3);
    expect(range.body.data.items[0].venue.name).toBe('Площадка для слотов');

    const descending = await request(app()).get(
      `/api/slots?venueId=${venueId}&dateFrom=${dateOnly(day1)}&dateTo=${dateOnly(day2)}&sort=start_desc`
    );
    expect(descending.body.data.items[0].startTime).toBe(day2.toISOString());
  });

  it('валидирует диапазон дат', async () => {
    const response = await request(app()).get('/api/slots?dateFrom=2026-12-31&dateTo=2026-12-01');
    expect(response.status).toBe(400);

    const hugePage = await request(app()).get('/api/slots?page=1e99');
    expect(hugePage.status).toBe(400);
    expect(hugePage.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('скрывает прошедшие слоты и слоты скрытых площадок от гостей, но показывает администратору', async () => {
    const past = await createSlot(venueId, new Date(Date.now() - 12 * 3600 * 1000));
    const hiddenVenue = await createVenue({ name: 'Скрытая площадка для слотов', isActive: false });
    const hiddenSlot = await createSlot(hiddenVenue.id, futureDate(9, 10));

    const guestPast = await request(app()).get(
      `/api/slots?venueId=${venueId}&dateFrom=${dateOnly(past.startTime)}&dateTo=${dateOnly(past.startTime)}`
    );
    expect(guestPast.status).toBe(200);
    expect(guestPast.body.data.items.some((item: any) => item.id === past.id)).toBe(false);

    const adminPast = await request(app())
      .get(`/api/slots?venueId=${venueId}&dateFrom=${dateOnly(past.startTime)}&dateTo=${dateOnly(past.startTime)}`)
      .set(authHeader(users.admin.token));
    expect(adminPast.status).toBe(200);
    expect(adminPast.body.data.items.some((item: any) => item.id === past.id)).toBe(true);

    const guestHidden = await request(app()).get(`/api/slots?venueId=${hiddenVenue.id}`);
    expect(guestHidden.status).toBe(200);
    expect(guestHidden.body.data.pagination.total).toBe(0);

    const adminHidden = await request(app())
      .get(`/api/slots?venueId=${hiddenVenue.id}`)
      .set(authHeader(users.admin.token));
    expect(adminHidden.status).toBe(200);
    expect(adminHidden.body.data.items.some((item: any) => item.id === hiddenSlot.id)).toBe(true);

    const guestHiddenSlot = await request(app()).get(`/api/slots/${hiddenSlot.id}`);
    expect(guestHiddenSlot.status).toBe(404);
    expect(guestHiddenSlot.body.error.code).toBe('NOT_FOUND');

    const userHiddenSlot = await request(app())
      .get(`/api/slots/${hiddenSlot.id}`)
      .set(authHeader(users.user.token));
    expect(userHiddenSlot.status).toBe(404);

    const adminHiddenSlot = await request(app())
      .get(`/api/slots/${hiddenSlot.id}`)
      .set(authHeader(users.admin.token));
    expect(adminHiddenSlot.status).toBe(200);
    expect(adminHiddenSlot.body.data.id).toBe(hiddenSlot.id);

    const guestActiveSlot = await request(app()).get(`/api/slots/${past.id}`);
    expect(guestActiveSlot.status).toBe(200);
  });
});

describe('Создание слотов (ADMIN)', () => {
  it('создаёт слот и запрещает пересечения и время в прошлом', async () => {
    const day = futureDate(12, 9);
    const created = await request(app())
      .post('/api/slots')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        startTime: day.toISOString(),
        endTime: new Date(day.getTime() + 3600 * 1000).toISOString(),
      });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('AVAILABLE');

    const overlap = await request(app())
      .post('/api/slots')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        startTime: new Date(day.getTime() + 30 * 60 * 1000).toISOString(),
        endTime: new Date(day.getTime() + 90 * 60 * 1000).toISOString(),
      });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('SLOT_OVERLAP');

    const adjacent = await request(app())
      .post('/api/slots')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        startTime: new Date(day.getTime() + 3600 * 1000).toISOString(),
        endTime: new Date(day.getTime() + 2 * 3600 * 1000).toISOString(),
      });
    expect(adjacent.status).toBe(201);

    const past = await request(app())
      .post('/api/slots')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        startTime: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
        endTime: new Date(Date.now() - 3600 * 1000).toISOString(),
      });
    expect(past.status).toBe(400);
    expect(past.body.error.code).toBe('SLOT_IN_PAST');
  });

  it('возвращает 400 при неверном диапазоне времени', async () => {
    const response = await request(app())
      .post('/api/slots')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        startTime: futureDate(13, 12).toISOString(),
        endTime: futureDate(13, 10).toISOString(),
      });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('запрещает создание слотов обычному пользователю', async () => {
    const response = await request(app())
      .post('/api/slots')
      .set(authHeader(users.user.token))
      .send({
        venueId,
        startTime: futureDate(14, 10).toISOString(),
        endTime: futureDate(14, 11).toISOString(),
      });
    expect(response.status).toBe(403);
  });

  it('массово создаёт слоты и пропускает дубликаты', async () => {
    const from = dateOnly(futureDate(20, 0));
    const to = dateOnly(futureDate(21, 0));
    const payload = {
      venueId,
      dateFrom: from,
      dateTo: to,
      dailyStart: '08:00',
      dailyEnd: '10:00',
      durationMinutes: 60,
    };

    const first = await request(app())
      .post('/api/slots/bulk')
      .set(authHeader(users.admin.token))
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.data).toEqual({ created: 4, skipped: 0 });

    const second = await request(app())
      .post('/api/slots/bulk')
      .set(authHeader(users.admin.token))
      .send(payload);
    expect(second.status).toBe(201);
    expect(second.body.data).toEqual({ created: 0, skipped: 4 });
  });

  it('валидирует период массового создания', async () => {
    const tooLong = await request(app())
      .post('/api/slots/bulk')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        dateFrom: '2027-01-01',
        dateTo: '2027-03-01',
        dailyStart: '08:00',
        dailyEnd: '10:00',
        durationMinutes: 60,
      });
    expect(tooLong.status).toBe(400);

    const reversed = await request(app())
      .post('/api/slots/bulk')
      .set(authHeader(users.admin.token))
      .send({
        venueId,
        dateFrom: '2027-01-10',
        dateTo: '2027-01-01',
        dailyStart: '08:00',
        dailyEnd: '10:00',
        durationMinutes: 60,
      });
    expect(reversed.status).toBe(400);
  });
});

describe('PATCH/DELETE /api/slots/:id', () => {
  it('блокирует и разблокирует свободный слот', async () => {
    const slot = await createSlot(venueId, futureDate(15, 10));

    const blocked = await request(app())
      .patch(`/api/slots/${slot.id}`)
      .set(authHeader(users.admin.token))
      .send({ status: 'BLOCKED' });
    expect(blocked.status).toBe(200);
    expect(blocked.body.data.status).toBe('BLOCKED');

    const available = await request(app())
      .patch(`/api/slots/${slot.id}`)
      .set(authHeader(users.admin.token))
      .send({ status: 'AVAILABLE' });
    expect(available.status).toBe(200);
    expect(available.body.data.status).toBe('AVAILABLE');
  });

  it('не изменяет и не удаляет забронированный слот', async () => {
    const slot = await createSlot(venueId, futureDate(16, 10), 1, 'BOOKED');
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

    const update = await request(app())
      .patch(`/api/slots/${slot.id}`)
      .set(authHeader(users.admin.token))
      .send({ status: 'BLOCKED' });
    expect(update.status).toBe(409);
    expect(update.body.error.code).toBe('SLOT_BOOKED');

    const remove = await request(app())
      .delete(`/api/slots/${slot.id}`)
      .set(authHeader(users.admin.token));
    expect(remove.status).toBe(409);
    expect(remove.body.error.code).toBe('SLOT_HAS_BOOKINGS');
  });

  it('переносит время и меняет статус свободного слота, проверяя пересечения и прошлое', async () => {
    const slot = await createSlot(venueId, futureDate(25, 10));
    const newStart = futureDate(25, 12);
    const newEnd = new Date(newStart.getTime() + 2 * 3600 * 1000);

    const updated = await request(app())
      .patch(`/api/slots/${slot.id}`)
      .set(authHeader(users.admin.token))
      .send({ startTime: newStart.toISOString(), endTime: newEnd.toISOString(), status: 'BLOCKED' });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({
      startTime: newStart.toISOString(),
      endTime: newEnd.toISOString(),
      status: 'BLOCKED',
    });

    const another = await createSlot(venueId, futureDate(26, 10));
    const overlap = await request(app())
      .patch(`/api/slots/${another.id}`)
      .set(authHeader(users.admin.token))
      .send({ startTime: newStart.toISOString(), endTime: newEnd.toISOString() });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('SLOT_OVERLAP');

    const toPast = await request(app())
      .patch(`/api/slots/${another.id}`)
      .set(authHeader(users.admin.token))
      .send({
        startTime: new Date(Date.now() - 12 * 3600 * 1000).toISOString(),
        endTime: new Date(Date.now() - 11 * 3600 * 1000).toISOString(),
      });
    expect(toPast.status).toBe(400);
    expect(toPast.body.error.code).toBe('SLOT_IN_PAST');
  });

  it('удаляет свободный слот и возвращает 404 для отсутствующего', async () => {
    const slot = await createSlot(venueId, futureDate(17, 10));

    const removed = await request(app())
      .delete(`/api/slots/${slot.id}`)
      .set(authHeader(users.admin.token));
    expect(removed.status).toBe(200);

    const missing = await prisma.slot.findUnique({ where: { id: slot.id } });
    expect(missing).toBeNull();

    const notFound = await request(app())
      .patch('/api/slots/00000000-0000-4000-8000-000000000000')
      .set(authHeader(users.admin.token))
      .send({ status: 'BLOCKED' });
    expect(notFound.status).toBe(404);
  });
});
