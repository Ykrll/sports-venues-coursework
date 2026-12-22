import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../lib/prisma';
import { cacheDeleteByPrefix } from '../lib/cache';
import { broadcastEvent } from '../lib/ws';
import { conflict, forbidden, notFound } from '../utils/errors';
import { buildPagination, type PaginatedData } from '../utils/response';
import type {
  createReviewSchema,
  listReviewsQuerySchema,
  updateReviewSchema,
} from '../schemas/review.schemas';

type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;
type CreateReviewInput = z.infer<typeof createReviewSchema>;
type UpdateReviewInput = z.infer<typeof updateReviewSchema>;

const reviewInclude = {
  user: { select: { id: true, name: true } },
  venue: { select: { id: true, name: true, type: true } },
} satisfies Prisma.ReviewInclude;

type ReviewWithRelations = Prisma.ReviewGetPayload<{ include: typeof reviewInclude }>;

export function mapReview(review: ReviewWithRelations) {
  return {
    id: review.id,
    userId: review.userId,
    venueId: review.venueId,
    rating: review.rating,
    comment: review.comment,
    user: review.user,
    venue: review.venue,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  };
}

export type ReviewDto = ReturnType<typeof mapReview>;

export interface ReviewStats {
  averageRating: number;
  totalReviews: number;
  distribution: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}

async function calculateReviewStats(where: Prisma.ReviewWhereInput): Promise<ReviewStats> {
  const reviews = await prisma.review.findMany({
    where,
    select: { rating: true },
  });

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;

  for (const review of reviews) {
    const rating = review.rating as 1 | 2 | 3 | 4 | 5;
    if (rating >= 1 && rating <= 5) {
      distribution[rating] += 1;
    }
    sum += review.rating;
  }

  return {
    averageRating:
      reviews.length > 0 ? Math.round((sum / reviews.length) * 100) / 100 : 0,
    totalReviews: reviews.length,
    distribution,
  };
}

export const reviewService = {
  async list(
    query: ListReviewsQuery
  ): Promise<PaginatedData<ReviewDto> & { stats: ReviewStats }> {
    const where: Prisma.ReviewWhereInput = {
      ...(query.venueId ? { venueId: query.venueId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.rating ? { rating: query.rating } : {}),
    };

    const statsWhere: Prisma.ReviewWhereInput = {
      ...(query.venueId ? { venueId: query.venueId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
    };

    let orderBy: Prisma.ReviewOrderByWithRelationInput[];
    switch (query.sort) {
      case 'oldest':
        orderBy = [{ createdAt: 'asc' }];
        break;
      case 'rating_desc':
        orderBy = [{ rating: 'desc' }, { createdAt: 'desc' }];
        break;
      case 'rating_asc':
        orderBy = [{ rating: 'asc' }, { createdAt: 'desc' }];
        break;
      case 'newest':
      default:
        orderBy = [{ createdAt: 'desc' }];
    }

    const [total, reviews, stats] = await prisma.$transaction([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        include: reviewInclude,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.review.findMany({
        where: statsWhere,
        select: { rating: true },
      }),
    ]);

    const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let sum = 0;
    for (const item of stats) {
      const rating = item.rating as 1 | 2 | 3 | 4 | 5;
      if (rating >= 1 && rating <= 5) {
        distribution[rating] += 1;
      }
      sum += item.rating;
    }

    const computedStats: ReviewStats = {
      averageRating:
        stats.length > 0 ? Math.round((sum / stats.length) * 100) / 100 : 0,
      totalReviews: stats.length,
      distribution,
    };

    return {
      items: reviews.map(mapReview),
      pagination: buildPagination(query.page, query.limit, total),
      stats: computedStats,
    };
  },

  async stats(venueId?: string): Promise<ReviewStats> {
    return calculateReviewStats(venueId ? { venueId } : {});
  },

  async create(userId: string, input: CreateReviewInput): Promise<ReviewDto> {
    const venue = await prisma.venue.findUnique({ where: { id: input.venueId } });
    if (!venue || !venue.isActive) {
      throw notFound('Площадка не найдена');
    }

    const existing = await prisma.review.findUnique({
      where: { userId_venueId: { userId, venueId: input.venueId } },
    });
    if (existing) {
      throw conflict('Вы уже оставляли отзыв об этой площадке', 'REVIEW_EXISTS');
    }

    const completedBooking = await prisma.booking.findFirst({
      where: {
        userId,
        status: 'COMPLETED',
        slot: { venueId: input.venueId },
      },
    });

    if (!completedBooking) {
      throw forbidden(
        'Оставить отзыв можно только после завершённой брони этой площадки'
      );
    }

    const review = await prisma.review.create({
      data: {
        userId,
        venueId: input.venueId,
        rating: input.rating,
        comment: input.comment ?? null,
      },
      include: reviewInclude,
    });

    await cacheDeleteByPrefix('venues:');
    broadcastEvent('review_updated', {
      reviewId: review.id,
      venueId: review.venueId,
      action: 'created',
    });

    return mapReview(review);
  },

  async update(id: string, userId: string, input: UpdateReviewInput): Promise<ReviewDto> {
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review) {
      throw notFound('Отзыв не найден');
    }

    if (review.userId !== userId) {
      throw forbidden('Можно редактировать только свой отзыв');
    }

    const updated = await prisma.review.update({
      where: { id },
      data: {
        ...(input.rating !== undefined ? { rating: input.rating } : {}),
        ...(input.comment !== undefined ? { comment: input.comment } : {}),
      },
      include: reviewInclude,
    });

    await cacheDeleteByPrefix('venues:');
    broadcastEvent('review_updated', {
      reviewId: updated.id,
      venueId: updated.venueId,
      action: 'updated',
    });

    return mapReview(updated);
  },

  async remove(id: string, actor: { id: string; role: string }): Promise<{ message: string }> {
    const review = await prisma.review.findUnique({ where: { id } });
    if (!review) {
      throw notFound('Отзыв не найден');
    }

    if (review.userId !== actor.id && actor.role !== 'ADMIN') {
      throw forbidden('Можно удалять только свои отзывы');
    }

    await prisma.review.delete({ where: { id } });
    await cacheDeleteByPrefix('venues:');
    broadcastEvent('review_updated', {
      reviewId: id,
      venueId: review.venueId,
      action: 'deleted',
    });

    return { message: 'Отзыв удалён' };
  },
};
