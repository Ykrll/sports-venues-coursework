import { beforeEach, describe, expect, it } from 'vitest';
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
import { getVenueNow } from '../../src/utils/dates';

const HOUR = 60 * 60 * 1000;
const venueNowPlus = (hours: number) => new Date(getVenueNow().getTime() + hours * HOUR);
const app = () => getApp();

let users: TestUsers;
let venueId: string;

beforeEach(async () => {
  users = await setupFixtures();
  const venue = await createVenue({ name: 'Площадка для броней', pricePerHour: 40 });
  venueId = venue.id;
});

async function bookSlot(token: string, slotId: string, notes?: string) {
  return request(app())
    .post('/api/bookings')
    .set(authHeader(token))
    .send({ slotId, ...(notes !== undefined ? { notes } : {}) });
}

async function createPaidBooking(token: string, start: Date) {
  const slot = await createSlot(venueId, start, 1);
  const created = await bookSlot(token, slot.id);
  expect(created.status).toBe(201);
  const paid = await request(app())
    .post(`/api/bookings/${created.body.data.id}/pay`)
    .set(authHeader(token))
    .send({});
  expect(paid.status).toBe(200);
  return { slot, booking: paid.body.data as { id: string; totalPrice: number } };
}

describe('POST /api/bookings', () => {
  it('создаёт бронирование, переводит слот в BOOKED и считает стоимость', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR), 1.5);

    const response = await bookSlot(users.user.token, slot.id, 'Приду с друзьями');

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toMatchObject({
      userId: users.user.id,
      slotId: slot.id,
      status: 'PENDING',
      paymentStatus: 'PENDING',
      basePrice: 60,
      discountPercent: 0,
      totalPrice: 60,
      refundAmount: null,
      notes: 'Приду с друзьями',
      user: { id: users.user.id, email: users.user.email },
    });
    expect(response.body.data.slot.status).toBe('BOOKED');
    expect(response.body.data.slot.venue.id).toBe(venueId);

    const storedSlot = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(storedSlot.status).toBe('BOOKED');

    const storedBooking = await prisma.booking.findUniqueOrThrow({
      where: { id: response.body.data.id },
    });
    expect(storedBooking.totalPrice).toBe(60);
  });

  it('применяет скидку активного абонемента', async () => {
    const subscription = await request(app())
      .post('/api/subscriptions')
      .set(authHeader(users.user2.token))
      .send({ type: 'MONTHLY' });
    expect(subscription.status).toBe(201);
    expect(subscription.body.data.discount).toBe(10);

    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR), 1);
    const response = await bookSlot(users.user2.token, slot.id);

    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      basePrice: 40,
      discountPercent: 10,
      totalPrice: 36,
    });
  });

  it('отклоняет занятый, заблокированный, прошедший и несуществующий слот', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));
    expect((await bookSlot(users.user.token, slot.id)).status).toBe(201);

    const duplicate = await bookSlot(users.user2.token, slot.id);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({
      success: false,
      error: { code: 'SLOT_UNAVAILABLE' },
    });

    const blockedSlot = await createSlot(venueId, new Date(Date.now() + 50 * HOUR), 1, 'BLOCKED');
    const blocked = await bookSlot(users.user.token, blockedSlot.id);
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('SLOT_BLOCKED');

    const pastSlot = await createSlot(venueId, new Date(Date.now() - 2 * HOUR));
    const past = await bookSlot(users.user.token, pastSlot.id);
    expect(past.status).toBe(400);
    expect(past.body.error.code).toBe('SLOT_IN_PAST');

    const missing = await bookSlot(users.user.token, '00000000-0000-4000-8000-000000000000');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    const invalid = await bookSlot(users.user.token, 'not-a-uuid');
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('требует авторизацию и валидирует комментарий', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));

    const unauth = await request(app()).post('/api/bookings').send({ slotId: slot.id });
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe('UNAUTHORIZED');

    const longNotes = await bookSlot(users.user.token, slot.id, 'x'.repeat(501));
    expect(longNotes.status).toBe(400);
    expect(longNotes.body.error.code).toBe('VALIDATION_ERROR');

    const nullByte = await bookSlot(users.user.token, slot.id, 'Комментарий\u0000');
    expect(nullByte.status).toBe(400);
    expect(nullByte.body.error.code).toBe('VALIDATION_ERROR');

    const stored = await prisma.booking.count();
    expect(stored).toBe(0);
  });

  it('отклоняет бронирование слота скрытой площадки', async () => {
    const hiddenVenue = await createVenue({ name: 'Скрытая площадка', isActive: false });
    const slot = await createSlot(hiddenVenue.id, new Date(Date.now() + 48 * HOUR));

    const response = await bookSlot(users.user.token, slot.id);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VENUE_INACTIVE');
  });

  it('при конкурентных запросах бронирует слот только один раз', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 72 * HOUR));
    const tokens = [users.user.token, users.user2.token, users.user.token, users.user2.token, users.admin.token];

    const responses = await Promise.all(tokens.map((token) => bookSlot(token, slot.id)));
    const statuses = responses.map((response) => response.status).sort((a, b) => a - b);

    expect(statuses).toEqual([201, 409, 409, 409, 409]);
    for (const response of responses.filter((item) => item.status === 409)) {
      expect(response.body.error.code).toBe('SLOT_UNAVAILABLE');
    }

    const bookingsInDb = await prisma.booking.count({ where: { slotId: slot.id } });
    expect(bookingsInDb).toBe(1);

    const storedSlot = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(storedSlot.status).toBe('BOOKED');
  });
});

describe('Оплата бронирования', () => {
  it('переводит бронь в CONFIRMED/PAID и идемпотентна при повторе', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));
    const created = await bookSlot(users.user.token, slot.id);
    const bookingId = created.body.data.id as string;

    const forbidden = await request(app())
      .post(`/api/bookings/${bookingId}/pay`)
      .set(authHeader(users.user2.token))
      .send({});
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');

    const paid = await request(app())
      .post(`/api/bookings/${bookingId}/pay`)
      .set(authHeader(users.user.token))
      .send({});
    expect(paid.status).toBe(200);
    expect(paid.body.data).toMatchObject({
      status: 'CONFIRMED',
      paymentStatus: 'PAID',
    });
    expect(paid.body.data.paymentId).toMatch(/^mock_/);

    const repeated = await request(app())
      .post(`/api/bookings/${bookingId}/pay`)
      .set(authHeader(users.user.token))
      .send({});
    expect(repeated.status).toBe(200);
    expect(repeated.body.data.paymentId).toBe(paid.body.data.paymentId);
    expect(repeated.body.data.status).toBe('CONFIRMED');

    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    expect(stored.paymentStatus).toBe('PAID');
    expect(stored.status).toBe('CONFIRMED');
  });

  it('администратор может оплатить чужую бронь, но не отменённую', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));
    const created = await bookSlot(users.user.token, slot.id);
    const bookingId = created.body.data.id as string;

    const byAdmin = await request(app())
      .post(`/api/bookings/${bookingId}/pay`)
      .set(authHeader(users.admin.token))
      .send({});
    expect(byAdmin.status).toBe(200);
    expect(byAdmin.body.data.status).toBe('CONFIRMED');

    const secondSlot = await createSlot(venueId, new Date(Date.now() + 50 * HOUR));
    const second = await bookSlot(users.user.token, secondSlot.id);
    const secondId = second.body.data.id as string;
    const cancelled = await request(app())
      .post(`/api/bookings/${secondId}/cancel`)
      .set(authHeader(users.user.token))
      .send({});
    expect(cancelled.status).toBe(200);

    const payCancelled = await request(app())
      .post(`/api/bookings/${secondId}/pay`)
      .set(authHeader(users.user.token))
      .send({});
    expect(payCancelled.status).toBe(409);
    expect(payCancelled.body.error.code).toBe('BOOKING_CANCELLED');

    const missing = await request(app())
      .post('/api/bookings/00000000-0000-4000-8000-000000000000/pay')
      .set(authHeader(users.user.token))
      .send({});
    expect(missing.status).toBe(404);
  });
});

describe('Отмена бронирования и возвраты', () => {
  it('возвращает 100 % при отмене более чем за 24 часа и освобождает слот', async () => {
    const { slot, booking } = await createPaidBooking(
      users.user.token,
      venueNowPlus(48)
    );

    const response = await request(app())
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({ reason: 'Изменились планы' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      refundAmount: 40,
      cancellationReason: 'Изменились планы',
    });
    expect(response.body.data.slot.status).toBe('AVAILABLE');

    const storedSlot = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(storedSlot.status).toBe('AVAILABLE');

    const rebook = await bookSlot(users.user2.token, slot.id);
    expect(rebook.status).toBe(201);

    const repeated = await request(app())
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({});
    expect(repeated.status).toBe(409);
    expect(repeated.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');
  });

  it('возвращает 50 % при отмене за 12–24 часа до начала', async () => {
    const { booking } = await createPaidBooking(users.user.token, venueNowPlus(18));

    const response = await request(app())
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      refundAmount: 20,
      cancellationReason: 'Отменено пользователем',
    });
    expect(response.body.data.slot.status).toBe('AVAILABLE');
  });

  it('не возвращает деньги при отмене менее чем за 12 часов', async () => {
    const { slot, booking } = await createPaidBooking(users.user.token, venueNowPlus(5));

    const response = await request(app())
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({ reason: 'Поздно' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'PAID',
      refundAmount: 0,
      cancellationReason: 'Поздно',
    });

    const storedSlot = await prisma.slot.findUniqueOrThrow({ where: { id: slot.id } });
    expect(storedSlot.status).toBe('AVAILABLE');
  });

  it('для неоплаченной брони возврат равен нулю', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));
    const created = await bookSlot(users.user.token, slot.id);

    const response = await request(app())
      .post(`/api/bookings/${created.body.data.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({});

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'PENDING',
      refundAmount: 0,
    });
  });

  it('запрещает отменять чужую, завершённую и уже начавшуюся бронь', async () => {
    const { slot, booking } = await createPaidBooking(users.user.token, venueNowPlus(48));

    const foreign = await request(app())
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(authHeader(users.user2.token))
      .send({});
    expect(foreign.status).toBe(403);

    await prisma.slot.update({
      where: { id: slot.id },
      data: {
        startTime: new Date(Date.now() - 12 * HOUR),
        endTime: new Date(Date.now() - 11 * HOUR),
      },
    });

    const completed = await request(app())
      .patch(`/api/bookings/${booking.id}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'COMPLETED' });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('COMPLETED');

    const cancelCompleted = await request(app())
      .post(`/api/bookings/${booking.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({});
    expect(cancelCompleted.status).toBe(409);
    expect(cancelCompleted.body.error.code).toBe('BOOKING_COMPLETED');

    const { slot: startedSlot, booking: startedBooking } = await createPaidBooking(
      users.user.token,
      new Date(Date.now() + 30 * HOUR)
    );
    await prisma.slot.update({
      where: { id: startedSlot.id },
      data: {
        startTime: new Date(Date.now() - 2 * HOUR),
        endTime: new Date(Date.now() - HOUR),
      },
    });

    const tooLate = await request(app())
      .post(`/api/bookings/${startedBooking.id}/cancel`)
      .set(authHeader(users.user.token))
      .send({});
    expect(tooLate.status).toBe(400);
    expect(tooLate.body.error.code).toBe('CANCEL_TOO_LATE');

    const missing = await request(app())
      .post('/api/bookings/00000000-0000-4000-8000-000000000000/cancel')
      .set(authHeader(users.user.token))
      .send({});
    expect(missing.status).toBe(404);
  });

  it('администратор может отменить чужую бронь с возвратом 100 % даже менее чем за 12 часов', async () => {
    const { booking } = await createPaidBooking(users.user.token, venueNowPlus(5));

    const response = await request(app())
      .patch(`/api/bookings/${booking.id}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'CANCELLED', reason: 'Площадка закрыта на ремонт' });

    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: 'CANCELLED',
      paymentStatus: 'REFUNDED',
      refundAmount: 40,
      cancellationReason: 'Площадка закрыта на ремонт',
    });
    expect(response.body.data.slot.status).toBe('AVAILABLE');
  });
});

describe('Смена статуса брони администратором', () => {
  it('завершает только подтверждённую бронь после окончания слота и проверяет права', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));
    const created = await bookSlot(users.user.token, slot.id);
    const bookingId = created.body.data.id as string;

    const asUser = await request(app())
      .patch(`/api/bookings/${bookingId}/status`)
      .set(authHeader(users.user.token))
      .send({ status: 'COMPLETED' });
    expect(asUser.status).toBe(403);

    const fromPending = await request(app())
      .patch(`/api/bookings/${bookingId}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'COMPLETED' });
    expect(fromPending.status).toBe(409);
    expect(fromPending.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const invalidStatus = await request(app())
      .patch(`/api/bookings/${bookingId}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'PENDING' });
    expect(invalidStatus.status).toBe(400);
    expect(invalidStatus.body.error.code).toBe('VALIDATION_ERROR');

    await request(app())
      .post(`/api/bookings/${bookingId}/pay`)
      .set(authHeader(users.user.token))
      .send({});

    const notFinished = await request(app())
      .patch(`/api/bookings/${bookingId}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'COMPLETED' });
    expect(notFinished.status).toBe(409);
    expect(notFinished.body.error.code).toBe('SLOT_NOT_FINISHED');

    await prisma.slot.update({
      where: { id: slot.id },
      data: {
        startTime: new Date(Date.now() - 12 * HOUR),
        endTime: new Date(Date.now() - 11 * HOUR),
      },
    });

    const completed = await request(app())
      .patch(`/api/bookings/${bookingId}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'COMPLETED' });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('COMPLETED');
    expect(completed.body.data.paymentStatus).toBe('PAID');

    const again = await request(app())
      .patch(`/api/bookings/${bookingId}/status`)
      .set(authHeader(users.admin.token))
      .send({ status: 'COMPLETED' });
    expect(again.status).toBe(409);

    const missing = await request(app())
      .patch('/api/bookings/00000000-0000-4000-8000-000000000000/status')
      .set(authHeader(users.admin.token))
      .send({ status: 'COMPLETED' });
    expect(missing.status).toBe(404);
  });
});

describe('Просмотр бронирований', () => {
  it('возвращает только свои брони, а администратору — все', async () => {
    const day1 = futureDate(40, 10);
    const day2 = futureDate(41, 10);
    const day3 = futureDate(42, 10);

    const slot1 = await createSlot(venueId, day1);
    const slot2 = await createSlot(venueId, day2);
    const slot3 = await createSlot(venueId, day3);

    const booking1 = await bookSlot(users.user.token, slot1.id);
    await request(app())
      .post(`/api/bookings/${booking1.body.data.id}/pay`)
      .set(authHeader(users.user.token))
      .send({});
    await bookSlot(users.user.token, slot2.id);
    await bookSlot(users.user2.token, slot3.id);

    const own = await request(app()).get('/api/bookings').set(authHeader(users.user.token));
    expect(own.status).toBe(200);
    expect(own.body.data.pagination).toMatchObject({ page: 1, limit: 10, total: 2, totalPages: 1 });
    expect(own.body.data.items).toHaveLength(2);
    expect(own.body.data.items.every((item: any) => item.userId === users.user.id)).toBe(true);

    const ownUser2 = await request(app()).get('/api/bookings').set(authHeader(users.user2.token));
    expect(ownUser2.body.data.items).toHaveLength(1);
    expect(ownUser2.body.data.items[0].userId).toBe(users.user2.id);

    const adminOwn = await request(app()).get('/api/bookings').set(authHeader(users.admin.token));
    expect(adminOwn.body.data.items).toHaveLength(0);

    const adminAll = await request(app())
      .get('/api/bookings?scope=all')
      .set(authHeader(users.admin.token));
    expect(adminAll.status).toBe(200);
    expect(adminAll.body.data.pagination.total).toBe(3);
    expect(adminAll.body.data.items).toHaveLength(3);

    const forbiddenScope = await request(app())
      .get('/api/bookings?scope=all')
      .set(authHeader(users.user.token));
    expect(forbiddenScope.status).toBe(403);

    const unauth = await request(app()).get('/api/bookings');
    expect(unauth.status).toBe(401);
  });

  it('поддерживает фильтры, сортировку и пагинацию', async () => {
    const venue2 = await createVenue({ name: 'Вторая площадка', pricePerHour: 25 });
    const day1 = futureDate(50, 10);
    const day2 = futureDate(51, 10);
    const day3 = futureDate(52, 10);
    const day4 = futureDate(53, 10);

    const s1 = await createSlot(venueId, day1);
    const s2 = await createSlot(venueId, day2);
    const s3 = await createSlot(venueId, day3);
    const s4 = await createSlot(venue2.id, day4);

    const b1 = await bookSlot(users.user.token, s1.id);
    await request(app())
      .post(`/api/bookings/${b1.body.data.id}/pay`)
      .set(authHeader(users.user.token))
      .send({});
    await bookSlot(users.user.token, s2.id);
    await bookSlot(users.user.token, s3.id);
    await bookSlot(users.user2.token, s4.id);

    const confirmed = await request(app())
      .get('/api/bookings?status=CONFIRMED')
      .set(authHeader(users.user.token));
    expect(confirmed.body.data.items).toHaveLength(1);
    expect(confirmed.body.data.items[0].id).toBe(b1.body.data.id);

    const byVenue = await request(app())
      .get(`/api/bookings?venueId=${venueId}`)
      .set(authHeader(users.user.token));
    expect(byVenue.body.data.pagination.total).toBe(3);

    const byDate = await request(app())
      .get(`/api/bookings?dateFrom=${dateOnly(day2)}&dateTo=${dateOnly(day2)}`)
      .set(authHeader(users.user.token));
    expect(byDate.body.data.items).toHaveLength(1);
    expect(byDate.body.data.items[0].slot.startTime).toBe(day2.toISOString());

    const sortedDesc = await request(app())
      .get('/api/bookings?sort=start_desc')
      .set(authHeader(users.user.token));
    expect(sortedDesc.body.data.items[0].slot.startTime).toBe(day3.toISOString());
    expect(sortedDesc.body.data.items[2].slot.startTime).toBe(day1.toISOString());

    const sortedAsc = await request(app())
      .get('/api/bookings?sort=start_asc&limit=2&page=2')
      .set(authHeader(users.user.token));
    expect(sortedAsc.body.data.items).toHaveLength(1);
    expect(sortedAsc.body.data.items[0].slot.startTime).toBe(day3.toISOString());
    expect(sortedAsc.body.data.pagination).toEqual({
      page: 2,
      limit: 2,
      total: 3,
      totalPages: 2,
    });

    const invalidStatus = await request(app())
      .get('/api/bookings?status=UNKNOWN')
      .set(authHeader(users.user.token));
    expect(invalidStatus.status).toBe(400);

    const invalidRange = await request(app())
      .get(`/api/bookings?dateFrom=${dateOnly(day3)}&dateTo=${dateOnly(day1)}`)
      .set(authHeader(users.user.token));
    expect(invalidRange.status).toBe(400);
  });

  it('отдаёт бронь по id только владельцу или администратору', async () => {
    const slot = await createSlot(venueId, new Date(Date.now() + 48 * HOUR));
    const created = await bookSlot(users.user.token, slot.id);
    const bookingId = created.body.data.id as string;

    const owner = await request(app())
      .get(`/api/bookings/${bookingId}`)
      .set(authHeader(users.user.token));
    expect(owner.status).toBe(200);
    expect(owner.body.data.id).toBe(bookingId);

    const foreign = await request(app())
      .get(`/api/bookings/${bookingId}`)
      .set(authHeader(users.user2.token));
    expect(foreign.status).toBe(403);

    const admin = await request(app())
      .get(`/api/bookings/${bookingId}`)
      .set(authHeader(users.admin.token));
    expect(admin.status).toBe(200);

    const missing = await request(app())
      .get('/api/bookings/00000000-0000-4000-8000-000000000000')
      .set(authHeader(users.user.token));
    expect(missing.status).toBe(404);

    const invalid = await request(app())
      .get('/api/bookings/not-a-uuid')
      .set(authHeader(users.user.token));
    expect(invalid.status).toBe(400);
  });
});
