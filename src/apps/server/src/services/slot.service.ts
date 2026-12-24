import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../lib/prisma';
import { broadcastEvent } from '../lib/ws';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildPagination, type PaginatedData } from '../utils/response';
import { getVenueNow, parseDateOnlyEndExclusive, parseDateOnlyStart } from '../utils/dates';
import type {
  bulkCreateSlotsSchema,
  createSlotSchema,
  listSlotsQuerySchema,
  updateSlotSchema,
} from '../schemas/slot.schemas';

type ListSlotsQuery = z.infer<typeof listSlotsQuerySchema>;
type CreateSlotInput = z.infer<typeof createSlotSchema>;
type UpdateSlotInput = z.infer<typeof updateSlotSchema>;
type BulkCreateSlotsInput = z.infer<typeof bulkCreateSlotsSchema>;

const DAY_MS = 24 * 60 * 60 * 1000;

export const slotVenueSelect = {
  id: true,
  name: true,
  type: true,
  address: true,
  pricePerHour: true,
  imageUrl: true,
} satisfies Prisma.VenueSelect;

const slotInclude = {
  venue: { select: slotVenueSelect },
} satisfies Prisma.SlotInclude;

type SlotWithVenue = Prisma.SlotGetPayload<{ include: typeof slotInclude }>;

export function mapSlot(slot: SlotWithVenue) {
  return {
    id: slot.id,
    venueId: slot.venueId,
    startTime: slot.startTime,
    endTime: slot.endTime,
    status: slot.status,
    venue: slot.venue,
    createdAt: slot.createdAt,
    updatedAt: slot.updatedAt,
  };
}

export type SlotDto = ReturnType<typeof mapSlot>;

function timeToMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export const slotService = {
  async list(
    query: ListSlotsQuery,
    options: { includeInactive?: boolean } = {}
  ): Promise<PaginatedData<SlotDto>> {
    const includeInactive = options.includeInactive === true;
    const where: Prisma.SlotWhereInput = {
      ...(query.venueId ? { venueId: query.venueId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(includeInactive ? {} : { venue: { isActive: true } }),
    };

    const startTime: Prisma.DateTimeFilter = {
      ...(includeInactive ? {} : { gt: getVenueNow() }),
    };
    if (query.date) {
      startTime.gte = parseDateOnlyStart(query.date);
      startTime.lt = parseDateOnlyEndExclusive(query.date);
    } else if (query.dateFrom || query.dateTo) {
      if (query.dateFrom) {
        startTime.gte = parseDateOnlyStart(query.dateFrom);
      }
      if (query.dateTo) {
        startTime.lt = parseDateOnlyEndExclusive(query.dateTo);
      }
    }
    if (Object.keys(startTime).length > 0) {
      where.startTime = startTime;
    }

    const orderBy: Prisma.SlotOrderByWithRelationInput[] = [
      { startTime: query.sort === 'start_desc' ? 'desc' : 'asc' },
      { id: 'asc' },
    ];

    const [total, slots] = await prisma.$transaction([
      prisma.slot.count({ where }),
      prisma.slot.findMany({
        where,
        include: slotInclude,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: slots.map(mapSlot),
      pagination: buildPagination(query.page, query.limit, total),
    };
  },

  async getById(id: string, options: { includeInactive?: boolean } = {}): Promise<SlotDto> {
    const includeInactive = options.includeInactive === true;
    const slot = await prisma.slot.findFirst({
      where: {
        id,
        ...(includeInactive ? {} : { venue: { isActive: true } }),
      },
      include: slotInclude,
    });
    if (!slot) {
      throw notFound('Слот не найден');
    }
    return mapSlot(slot);
  },

  async create(input: CreateSlotInput): Promise<SlotDto> {
    const venue = await prisma.venue.findUnique({ where: { id: input.venueId } });
    if (!venue) {
      throw notFound('Площадка не найдена');
    }

    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);

    if (endTime.getTime() <= startTime.getTime()) {
      throw badRequest('Время окончания должно быть позже времени начала', 'INVALID_TIME_RANGE');
    }

    if (startTime.getTime() <= getVenueNow().getTime()) {
      throw badRequest('Нельзя создать слот в прошлом', 'SLOT_IN_PAST');
    }

    const overlap = await prisma.slot.findFirst({
      where: {
        venueId: input.venueId,
        startTime: { lt: endTime },
        endTime: { gt: startTime },
      },
    });

    if (overlap) {
      throw conflict('Слот пересекается с существующим слотом этой площадки', 'SLOT_OVERLAP');
    }

    const slot = await prisma.slot.create({
      data: {
        venueId: input.venueId,
        startTime,
        endTime,
        status: input.status ?? 'AVAILABLE',
      },
      include: slotInclude,
    });

    broadcastEvent('slot_updated', {
      slotId: slot.id,
      venueId: slot.venueId,
      status: slot.status,
      action: 'created',
    });

    return mapSlot(slot);
  },

  async bulkCreate(input: BulkCreateSlotsInput): Promise<{ created: number; skipped: number }> {
    const venue = await prisma.venue.findUnique({ where: { id: input.venueId } });
    if (!venue) {
      throw notFound('Площадка не найдена');
    }

    const rangeStart = parseDateOnlyStart(input.dateFrom);
    const rangeEnd = parseDateOnlyEndExclusive(input.dateTo);

    const existingSlots = await prisma.slot.findMany({
      where: {
        venueId: input.venueId,
        startTime: { gte: rangeStart, lt: rangeEnd },
      },
      select: { startTime: true, endTime: true },
    });

    const intervals = existingSlots.map((slot) => ({
      start: slot.startTime.getTime(),
      end: slot.endTime.getTime(),
    }));

    const dailyStartMinutes = timeToMinutes(input.dailyStart);
    const dailyEndMinutes = timeToMinutes(input.dailyEnd);
    const durationMs = input.durationMinutes * 60 * 1000;
    const now = getVenueNow().getTime();
    const daysCount = Math.round((rangeEnd.getTime() - rangeStart.getTime()) / DAY_MS);

    const candidates: Array<{
      venueId: string;
      startTime: Date;
      endTime: Date;
      status: 'AVAILABLE';
    }> = [];
    let skipped = 0;

    for (let dayIndex = 0; dayIndex < daysCount; dayIndex += 1) {
      const dayStart = rangeStart.getTime() + dayIndex * DAY_MS;
      for (
        let minutes = dailyStartMinutes;
        minutes + input.durationMinutes <= dailyEndMinutes;
        minutes += input.durationMinutes
      ) {
        const startTime = new Date(dayStart + minutes * 60 * 1000);
        const endTime = new Date(startTime.getTime() + durationMs);

        if (startTime.getTime() <= now) {
          skipped += 1;
          continue;
        }

        const overlaps = intervals.some(
          (interval) =>
            startTime.getTime() < interval.end && endTime.getTime() > interval.start
        );
        if (overlaps) {
          skipped += 1;
          continue;
        }

        candidates.push({
          venueId: input.venueId,
          startTime,
          endTime,
          status: 'AVAILABLE',
        });
        intervals.push({ start: startTime.getTime(), end: endTime.getTime() });
      }
    }

    let created = 0;
    if (candidates.length > 0) {
      const result = await prisma.slot.createMany({
        data: candidates,
        skipDuplicates: true,
      });
      created = result.count;
    }

    const totalGenerated = skipped + candidates.length;
    broadcastEvent('slot_updated', {
      venueId: input.venueId,
      action: 'bulk_created',
      created,
    });

    return { created, skipped: totalGenerated - created };
  },

  async update(id: string, input: UpdateSlotInput): Promise<SlotDto> {
    const slot = await prisma.slot.findUnique({ where: { id } });
    if (!slot) {
      throw notFound('Слот не найден');
    }

    if (slot.status === 'BOOKED') {
      throw conflict(
        'Нельзя изменить забронированный слот. Сначала отмените бронирование.',
        'SLOT_BOOKED'
      );
    }

    const newStart = input.startTime ? new Date(input.startTime) : slot.startTime;
    const newEnd = input.endTime ? new Date(input.endTime) : slot.endTime;
    const timeChanged =
      newStart.getTime() !== slot.startTime.getTime() ||
      newEnd.getTime() !== slot.endTime.getTime();

    if (newEnd.getTime() <= newStart.getTime()) {
      throw badRequest('Время окончания должно быть позже времени начала', 'INVALID_TIME_RANGE');
    }

    if (timeChanged) {
      if (newStart.getTime() <= getVenueNow().getTime()) {
        throw badRequest('Нельзя перенести слот в прошлое', 'SLOT_IN_PAST');
      }

      const overlap = await prisma.slot.findFirst({
        where: {
          venueId: slot.venueId,
          id: { not: slot.id },
          startTime: { lt: newEnd },
          endTime: { gt: newStart },
        },
      });

      if (overlap) {
        throw conflict('Слот пересекается с другим слотом этой площадки', 'SLOT_OVERLAP');
      }
    }

    const updated = await prisma.slot.update({
      where: { id },
      data: {
        ...(input.startTime !== undefined ? { startTime: newStart } : {}),
        ...(input.endTime !== undefined ? { endTime: newEnd } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: slotInclude,
    });

    broadcastEvent('slot_updated', {
      slotId: updated.id,
      venueId: updated.venueId,
      status: updated.status,
      action: 'updated',
    });

    return mapSlot(updated);
  },

  async remove(id: string): Promise<{ message: string }> {
    const slot = await prisma.slot.findUnique({ where: { id } });
    if (!slot) {
      throw notFound('Слот не найден');
    }

    const bookingsCount = await prisma.booking.count({ where: { slotId: id } });
    if (bookingsCount > 0) {
      throw conflict('Нельзя удалить слот, по которому есть бронирования', 'SLOT_HAS_BOOKINGS');
    }

    await prisma.slot.delete({ where: { id } });
    broadcastEvent('slot_updated', {
      slotId: id,
      venueId: slot.venueId,
      action: 'deleted',
    });

    return { message: 'Слот удалён' };
  },
};
