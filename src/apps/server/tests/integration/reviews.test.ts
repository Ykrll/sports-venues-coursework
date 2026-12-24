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

const HOUR = 60 * 60 * 1000;
const app = () => getApp();

let users: TestUsers;
let venueId: string;

beforeEach(async () => {
  users = await setupFixtures();
  const venue = await createVenue({ name: 'Площадка с отзывами', pricePerHour: 30 });
  venueId = venue.id;
});

async function completeBooking(userToken: string, targetVenueId: string, daysAhead = 40) {
  const slot = await createSlot(targetVenueId, futureDate(daysAhead, 10));
  const created = await request(app())
    .post('/api/bookings')
    .set(authHeader(userToken))
    .send({ slotId: slot.id });
  if (created.status !== 201) {
    throw new Error(`Не удалось создать бронь: ${created.status}`);
  }
  const bookingId = created.body.data.id as string;

  const paid = await request(app())
    .post(`/api/bookings/${bookingId}/pay`)
    .set(authHeader(userToken))
    .send({});
  if (paid.status !== 200) {
    throw new Error(`Не удалось оплатить бронь: ${paid.status}`);
  }

  // Завершать бронь можно только после окончания слота.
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
  if (completed.status !== 200) {
    throw new Error(`Не удалось завершить бронь: ${completed.status}`);
  }

  return { slot, bookingId };
}

async function createReview(
  userToken: string,
  targetVenueId: string,
  rating: number,
  comment?: string
) {
  return request(app())
    .post('/api/reviews')
    .set(authHeader(userToken))
    .send({ venueId: targetVenueId, rating, ...(comment !== undefined ? { comment } : {}) });
}

describe('POST /api/reviews', () => {
  it('разрешает отзыв только после завершённой брони и обновляет рейтинг площадки', async () => {
    const unauth = await request(app())
      .post('/api/reviews')
      .send({ venueId, rating: 5, comment: 'Отлично' });
    expect(unauth.status).toBe(401);

    const withoutBooking = await createReview(users.user.token, venueId, 5, 'Отлично');
    expect(withoutBooking.status).toBe(403);
    expect(withoutBooking.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN' },
    });

    await completeBooking(users.user.token, venueId);

    const created = await createReview(users.user.token, venueId, 5, 'Отличная площадка');
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      userId: users.user.id,
      venueId,
      rating: 5,
      comment: 'Отличная площадка',
      user: { id: users.user.id, name: 'Пользователь' },
      venue: { id: venueId, name: 'Площадка с отзывами', type: 'FOOTBALL' },
    });

    const venue = await request(app()).get(`/api/venues/${venueId}`);
    expect(venue.status).toBe(200);
    expect(venue.body.data).toMatchObject({ averageRating: 5, reviewCount: 1 });

    const list = await request(app()).get(`/api/venues?search=${encodeURIComponent('Площадка с отзывами')}`);
    expect(list.body.data.items[0]).toMatchObject({ averageRating: 5, reviewCount: 1 });

    const duplicate = await createReview(users.user.token, venueId, 4, 'Повторный отзыв');
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('REVIEW_EXISTS');

    const otherWithoutBooking = await createReview(users.user2.token, venueId, 5);
    expect(otherWithoutBooking.status).toBe(403);
  });

  it('валидирует оценку, комментарий и существование активной площадки', async () => {
    await completeBooking(users.user.token, venueId);

    const zero = await createReview(users.user.token, venueId, 0);
    expect(zero.status).toBe(400);
    expect(zero.body.error.code).toBe('VALIDATION_ERROR');

    const tooHigh = await createReview(users.user.token, venueId, 6);
    expect(tooHigh.status).toBe(400);

    const fractional = await createReview(users.user.token, venueId, 3.5);
    expect(fractional.status).toBe(400);

    const longComment = await createReview(users.user.token, venueId, 4, 'x'.repeat(2001));
    expect(longComment.status).toBe(400);

    const noRating = await request(app())
      .post('/api/reviews')
      .set(authHeader(users.user.token))
      .send({ venueId, comment: 'Без оценки' });
    expect(noRating.status).toBe(400);

    const missingVenue = await createReview(
      users.user.token,
      '00000000-0000-4000-8000-000000000000',
      4
    );
    expect(missingVenue.status).toBe(404);

    await prisma.venue.update({ where: { id: venueId }, data: { isActive: false } });
    const inactiveVenue = await createReview(users.user.token, venueId, 4);
    expect(inactiveVenue.status).toBe(404);

    expect(await prisma.review.count()).toBe(0);
  });
});

describe('GET /api/reviews', () => {
  it('возвращает список с фильтрами, сортировкой, пагинацией и статистикой', async () => {
    const venue2 = await createVenue({ name: 'Вторая площадка с отзывами', pricePerHour: 20 });

    await completeBooking(users.user.token, venueId, 40);
    await completeBooking(users.user2.token, venueId, 41);
    await completeBooking(users.user.token, venue2.id, 42);

    const reviewUserVenue1 = await createReview(users.user.token, venueId, 4, 'Хорошо');
    const reviewUser2Venue1 = await createReview(users.user2.token, venueId, 2, 'Средне');
    const reviewUserVenue2 = await createReview(users.user.token, venue2.id, 5, 'Отлично');
    expect(reviewUserVenue1.status).toBe(201);
    expect(reviewUser2Venue1.status).toBe(201);
    expect(reviewUserVenue2.status).toBe(201);

    const byVenue = await request(app()).get(`/api/reviews?venueId=${venueId}`);
    expect(byVenue.status).toBe(200);
    expect(byVenue.body.data.items).toHaveLength(2);
    expect(byVenue.body.data.pagination).toMatchObject({
      page: 1,
      limit: 10,
      total: 2,
      totalPages: 1,
    });
    expect(byVenue.body.data.stats).toEqual({
      averageRating: 3,
      totalReviews: 2,
      distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 },
    });

    const ratingDesc = await request(app()).get(`/api/reviews?venueId=${venueId}&sort=rating_desc`);
    expect(ratingDesc.body.data.items.map((item: any) => item.rating)).toEqual([4, 2]);

    const ratingAsc = await request(app()).get(`/api/reviews?venueId=${venueId}&sort=rating_asc`);
    expect(ratingAsc.body.data.items.map((item: any) => item.rating)).toEqual([2, 4]);

    const byRating = await request(app()).get('/api/reviews?rating=5');
    expect(byRating.body.data.items).toHaveLength(1);
    expect(byRating.body.data.items[0].venueId).toBe(venue2.id);

    const byUser = await request(app()).get(`/api/reviews?userId=${users.user.id}`);
    expect(byUser.body.data.items).toHaveLength(2);
    expect(byUser.body.data.pagination.total).toBe(2);

    const paged = await request(app()).get(`/api/reviews?venueId=${venueId}&limit=1&page=2`);
    expect(paged.body.data.items).toHaveLength(1);
    expect(paged.body.data.pagination).toEqual({
      page: 2,
      limit: 1,
      total: 2,
      totalPages: 2,
    });

    const venueStats = await request(app()).get(`/api/reviews/stats?venueId=${venueId}`);
    expect(venueStats.status).toBe(200);
    expect(venueStats.body.data).toEqual({
      averageRating: 3,
      totalReviews: 2,
      distribution: { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 },
    });

    const allStats = await request(app()).get('/api/reviews/stats');
    expect(allStats.body.data.totalReviews).toBe(3);
    expect(allStats.body.data.averageRating).toBe(3.67);

    const venueDetails = await request(app()).get(`/api/venues/${venueId}`);
    expect(venueDetails.body.data).toMatchObject({ averageRating: 3, reviewCount: 2 });

    const badRating = await request(app()).get('/api/reviews?rating=6');
    expect(badRating.status).toBe(400);

    const badVenue = await request(app()).get('/api/reviews?venueId=not-a-uuid');
    expect(badVenue.status).toBe(400);

    const hugePage = await request(app()).get('/api/reviews?page=1e99');
    expect(hugePage.status).toBe(400);
    expect(hugePage.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PATCH/DELETE /api/reviews/:id', () => {
  it('позволяет редактировать и удалять только свой отзыв (администратор — любой)', async () => {
    await completeBooking(users.user.token, venueId, 40);
    const created = await createReview(users.user.token, venueId, 4, 'Неплохо');
    const reviewId = created.body.data.id as string;

    const foreignUpdate = await request(app())
      .patch(`/api/reviews/${reviewId}`)
      .set(authHeader(users.user2.token))
      .send({ rating: 1 });
    expect(foreignUpdate.status).toBe(403);

    const emptyUpdate = await request(app())
      .patch(`/api/reviews/${reviewId}`)
      .set(authHeader(users.user.token))
      .send({});
    expect(emptyUpdate.status).toBe(400);
    expect(emptyUpdate.body.error.code).toBe('VALIDATION_ERROR');

    const invalidUpdate = await request(app())
      .patch(`/api/reviews/${reviewId}`)
      .set(authHeader(users.user.token))
      .send({ rating: 6 });
    expect(invalidUpdate.status).toBe(400);

    const updated = await request(app())
      .patch(`/api/reviews/${reviewId}`)
      .set(authHeader(users.user.token))
      .send({ rating: 1, comment: null });
    expect(updated.status).toBe(200);
    expect(updated.body.data).toMatchObject({ rating: 1, comment: null });

    const venueAfterUpdate = await request(app()).get(`/api/venues/${venueId}`);
    expect(venueAfterUpdate.body.data).toMatchObject({ averageRating: 1, reviewCount: 1 });

    const missingUpdate = await request(app())
      .patch('/api/reviews/00000000-0000-4000-8000-000000000000')
      .set(authHeader(users.user.token))
      .send({ rating: 5 });
    expect(missingUpdate.status).toBe(404);

    const foreignDelete = await request(app())
      .delete(`/api/reviews/${reviewId}`)
      .set(authHeader(users.user2.token));
    expect(foreignDelete.status).toBe(403);

    const deleted = await request(app())
      .delete(`/api/reviews/${reviewId}`)
      .set(authHeader(users.user.token));
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.message).toBe('Отзыв удалён');
    expect(await prisma.review.findUnique({ where: { id: reviewId } })).toBeNull();

    const venueAfterDelete = await request(app()).get(`/api/venues/${venueId}`);
    expect(venueAfterDelete.body.data).toMatchObject({ averageRating: 0, reviewCount: 0 });

    const recreated = await createReview(users.user.token, venueId, 5, 'Повторно после удаления');
    expect(recreated.status).toBe(201);

    const adminDelete = await request(app())
      .delete(`/api/reviews/${recreated.body.data.id}`)
      .set(authHeader(users.admin.token));
    expect(adminDelete.status).toBe(200);

    const missingDelete = await request(app())
      .delete('/api/reviews/00000000-0000-4000-8000-000000000000')
      .set(authHeader(users.admin.token));
    expect(missingDelete.status).toBe(404);
  });
});
