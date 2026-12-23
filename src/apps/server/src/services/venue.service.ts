import { Prisma, type VenueType } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../lib/prisma';
import { cacheDeleteByPrefix, cacheGet, cacheSet } from '../lib/cache';
import { broadcastEvent } from '../lib/ws';
import { conflict, notFound } from '../utils/errors';
import { buildPagination, type PaginatedData } from '../utils/response';
import type {
  createVenueSchema,
  listVenuesQuerySchema,
  updateVenueSchema,
} from '../schemas/venue.schemas';

type ListVenuesQuery = z.infer<typeof listVenuesQuerySchema>;
type CreateVenueInput = z.infer<typeof createVenueSchema>;
type UpdateVenueInput = z.infer<typeof updateVenueSchema>;

const venueInclude = {
  reviews: { select: { rating: true } },
} satisfies Prisma.VenueInclude;

type VenueWithReviews = Prisma.VenueGetPayload<{ include: typeof venueInclude }>;

export function mapVenue(venue: VenueWithReviews) {
  const reviewCount = venue.reviews.length;
  const averageRating =
    reviewCount > 0
      ? Math.round((venue.reviews.reduce((sum, review) => sum + review.rating, 0) / reviewCount) * 100) /
        100
      : 0;

  return {
    id: venue.id,
    name: venue.name,
    type: venue.type,
    address: venue.address,
    description: venue.description,
    pricePerHour: venue.pricePerHour,
    imageUrl: venue.imageUrl,
    amenities: venue.amenities,
    isActive: venue.isActive,
    averageRating,
    reviewCount,
    createdAt: venue.createdAt,
    updatedAt: venue.updatedAt,
  };
}

export type VenueDto = ReturnType<typeof mapVenue>;

const CACHE_PREFIX = 'venues:';
const LIST_TTL_SECONDS = 60;
const DETAIL_TTL_SECONDS = 120;

export const venueService = {
  async list(query: ListVenuesQuery): Promise<PaginatedData<VenueDto>> {
    const isPublicQuery = !query.includeInactive;
    const cacheKey = `${CACHE_PREFIX}list:${JSON.stringify(query)}`;

    if (isPublicQuery) {
      const cached = await cacheGet<PaginatedData<VenueDto>>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const where: Prisma.VenueWhereInput = {
      ...(query.includeInactive ? {} : { isActive: true }),
      ...(query.type ? { type: query.type as VenueType } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { address: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            pricePerHour: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
    };

    const offset = (query.page - 1) * query.limit;
    let total: number;
    let items: VenueDto[];

    if (query.sort === 'rating_desc') {
      const conditions: Prisma.Sql[] = [];
      if (!query.includeInactive) {
        conditions.push(Prisma.sql`v."isActive" = true`);
      }
      if (query.type) {
        conditions.push(Prisma.sql`v."type" = ${query.type}::"VenueType"`);
      }
      if (query.search) {
        const escaped = query.search.replace(/[\\%_]/g, '\\$&');
        const pattern = `%${escaped}%`;
        conditions.push(
          Prisma.sql`(v."name" ILIKE ${pattern} OR v."address" ILIKE ${pattern})`
        );
      }
      if (query.minPrice !== undefined) {
        conditions.push(Prisma.sql`v."pricePerHour" >= ${query.minPrice}`);
      }
      if (query.maxPrice !== undefined) {
        conditions.push(Prisma.sql`v."pricePerHour" <= ${query.maxPrice}`);
      }
      const whereSql =
        conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;

      const [count, rows] = await prisma.$transaction([
        prisma.venue.count({ where }),
        prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
          SELECT v."id"
          FROM "venues" v
          LEFT JOIN (
            SELECT "venueId", AVG("rating")::double precision AS avg_rating, COUNT(*)::int AS review_count
            FROM "reviews"
            GROUP BY "venueId"
          ) r ON r."venueId" = v."id"
          ${whereSql}
          ORDER BY COALESCE(r.avg_rating, 0) DESC, COALESCE(r.review_count, 0) DESC, v."name" ASC
          LIMIT ${query.limit} OFFSET ${offset}
        `),
      ]);
      total = count;

      const ids = rows.map((row) => row.id);
      if (ids.length === 0) {
        items = [];
      } else {
        const venues = await prisma.venue.findMany({
          where: { id: { in: ids } },
          include: venueInclude,
        });
        const byId = new Map(venues.map((venue) => [venue.id, venue]));
        items = ids
          .map((id) => byId.get(id))
          .filter((venue): venue is VenueWithReviews => Boolean(venue))
          .map(mapVenue);
      }
    } else {
      const orderBy: Prisma.VenueOrderByWithRelationInput[] =
        query.sort === 'price_asc'
          ? [{ pricePerHour: 'asc' }, { name: 'asc' }]
          : query.sort === 'price_desc'
            ? [{ pricePerHour: 'desc' }, { name: 'asc' }]
            : query.sort === 'name_asc'
              ? [{ name: 'asc' }]
              : [{ createdAt: 'desc' }];

      const [count, venues] = await prisma.$transaction([
        prisma.venue.count({ where }),
        prisma.venue.findMany({
          where,
          include: venueInclude,
          orderBy,
          skip: offset,
          take: query.limit,
        }),
      ]);
      total = count;
      items = venues.map(mapVenue);
    }

    const result: PaginatedData<VenueDto> = {
      items,
      pagination: buildPagination(query.page, query.limit, total),
    };

    if (isPublicQuery) {
      await cacheSet(cacheKey, result, LIST_TTL_SECONDS);
    }

    return result;
  },

  async getById(id: string, includeInactive = false): Promise<VenueDto> {
    const cacheKey = `${CACHE_PREFIX}detail:${id}`;
    if (!includeInactive) {
      const cached = await cacheGet<VenueDto>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const venue = await prisma.venue.findUnique({
      where: { id },
      include: venueInclude,
    });

    if (!venue || (!venue.isActive && !includeInactive)) {
      throw notFound('Площадка не найдена');
    }

    const mapped = mapVenue(venue);
    if (!includeInactive) {
      await cacheSet(cacheKey, mapped, DETAIL_TTL_SECONDS);
    }
    return mapped;
  },

  async create(input: CreateVenueInput): Promise<VenueDto> {
    const venue = await prisma.venue.create({
      data: {
        name: input.name,
        type: input.type,
        address: input.address,
        description: input.description ?? null,
        pricePerHour: input.pricePerHour,
        imageUrl: input.imageUrl ?? null,
        amenities: input.amenities ?? [],
        isActive: input.isActive ?? true,
      },
      include: venueInclude,
    });

    await cacheDeleteByPrefix(CACHE_PREFIX);
    broadcastEvent('venue_updated', { venueId: venue.id, action: 'created' });
    return mapVenue(venue);
  },

  async update(id: string, input: UpdateVenueInput): Promise<VenueDto> {
    const existing = await prisma.venue.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Площадка не найдена');
    }

    const venue = await prisma.venue.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.pricePerHour !== undefined ? { pricePerHour: input.pricePerHour } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
        ...(input.amenities !== undefined ? { amenities: input.amenities } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: venueInclude,
    });

    await cacheDeleteByPrefix(CACHE_PREFIX);
    broadcastEvent('venue_updated', { venueId: venue.id, action: 'updated' });
    return mapVenue(venue);
  },

  async remove(id: string): Promise<{ message: string }> {
    const existing = await prisma.venue.findUnique({ where: { id } });
    if (!existing) {
      throw notFound('Площадка не найдена');
    }

    const bookingsCount = await prisma.booking.count({
      where: { slot: { venueId: id } },
    });

    if (bookingsCount > 0) {
      throw conflict(
        'Нельзя удалить площадку, по которой есть бронирования. Сделайте её неактивной.',
        'VENUE_HAS_BOOKINGS'
      );
    }

    await prisma.venue.delete({ where: { id } });
    await cacheDeleteByPrefix(CACHE_PREFIX);
    broadcastEvent('venue_updated', { venueId: id, action: 'deleted' });
    return { message: 'Площадка удалена' };
  },
};
