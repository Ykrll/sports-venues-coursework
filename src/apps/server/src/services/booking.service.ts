import { Prisma, type Role } from '@prisma/client';
import { randomUUID } from 'crypto';
import type { z } from 'zod';
import { prisma } from '../lib/prisma';
import { broadcastEvent } from '../lib/ws';
import { bookingsCancelledTotal, bookingsCreatedTotal } from '../lib/metrics';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors';
import { buildPagination, type PaginatedData } from '../utils/response';
import {
  applyDiscount,
  calculateBasePrice,
  calculateRefundAmount,
  calculateRefundPercent,
} from '../utils/pricing';
import { getVenueNow, parseDateOnlyEndExclusive, parseDateOnlyStart } from '../utils/dates';
import { slotVenueSelect } from './slot.service';
import type {
  cancelBookingSchema,
  createBookingSchema,
  listBookingsQuerySchema,
  updateBookingStatusSchema,
} from '../schemas/booking.schemas';

type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;
type CreateBookingInput = z.infer<typeof createBookingSchema>;
type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
type UpdateBookingStatusInput = z.infer<typeof updateBookingStatusSchema>;

interface Actor {
  id: string;
  role: Role;
}

const bookingInclude = {
  user: { select: { id: true, name: true, email: true } },
  slot: {
    include: {
      venue: { select: slotVenueSelect },
    },
  },
} satisfies Prisma.BookingInclude;

type BookingWithRelations = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export function mapBooking(booking: BookingWithRelations) {
  return {
    id: booking.id,
    userId: booking.userId,
    slotId: booking.slotId,
    status: booking.status,
    basePrice: booking.basePrice,
    discountPercent: booking.discountPercent,
    totalPrice: booking.totalPrice,
    paymentStatus: booking.paymentStatus,
    paymentId: booking.paymentId,
    refundAmount: booking.refundAmount,
    cancellationReason: booking.cancellationReason,
    notes: booking.notes,
    user: booking.user,
    slot: {
      id: booking.slot.id,
      startTime: booking.slot.startTime,
      endTime: booking.slot.endTime,
      status: booking.slot.status,
      venue: booking.slot.venue,
    },
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
  };
}

export type BookingDto = ReturnType<typeof mapBooking>;

export const bookingService = {
  async list(
    actor: Actor,
    query: ListBookingsQuery
  ): Promise<PaginatedData<BookingDto>> {
    if (query.scope === 'all' && actor.role !== 'ADMIN') {
      throw forbidden('Просмотр всех бронирований доступен только администратору');
    }

    const where: Prisma.BookingWhereInput = {
      ...(query.scope === 'all' ? {} : { userId: actor.id }),
      ...(query.status ? { status: query.status } : {}),
    };

    const slotFilter: Prisma.SlotWhereInput = {};
    if (query.venueId) {
      slotFilter.venueId = query.venueId;
    }
    if (query.dateFrom || query.dateTo) {
      slotFilter.startTime = {
        ...(query.dateFrom ? { gte: parseDateOnlyStart(query.dateFrom) } : {}),
        ...(query.dateTo ? { lt: parseDateOnlyEndExclusive(query.dateTo) } : {}),
      };
    }
    if (Object.keys(slotFilter).length > 0) {
      where.slot = slotFilter;
    }

    let orderBy: Prisma.BookingOrderByWithRelationInput[];
    if (query.sort === 'start_asc') {
      orderBy = [{ slot: { startTime: 'asc' } }, { createdAt: 'desc' }];
    } else if (query.sort === 'start_desc') {
      orderBy = [{ slot: { startTime: 'desc' } }, { createdAt: 'desc' }];
    } else {
      orderBy = [{ createdAt: 'desc' }];
    }

    const [total, bookings] = await prisma.$transaction([
      prisma.booking.count({ where }),
      prisma.booking.findMany({
        where,
        include: bookingInclude,
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: bookings.map(mapBooking),
      pagination: buildPagination(query.page, query.limit, total),
    };
  },

  async getById(id: string, actor: Actor): Promise<BookingDto> {
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });

    if (!booking) {
      throw notFound('Бронирование не найдено');
    }

    if (booking.userId !== actor.id && actor.role !== 'ADMIN') {
      throw forbidden('Нет доступа к чужому бронированию');
    }

    return mapBooking(booking);
  },

  async create(userId: string, input: CreateBookingInput): Promise<BookingDto> {
    try {
      const booking = await prisma.$transaction(async (tx) => {
        const slot = await tx.slot.findUnique({
          where: { id: input.slotId },
          include: { venue: true },
        });

        if (!slot) {
          throw notFound('Слот не найден');
        }

        if (!slot.venue.isActive) {
          throw badRequest('Площадка скрыта и недоступна для бронирования', 'VENUE_INACTIVE');
        }

        const now = new Date();
        if (slot.startTime.getTime() <= getVenueNow().getTime()) {
          throw badRequest('Слот уже начался или завершился', 'SLOT_IN_PAST');
        }

        if (slot.status === 'BLOCKED') {
          throw conflict('Слот заблокирован администратором', 'SLOT_BLOCKED');
        }

        if (slot.status !== 'AVAILABLE') {
          throw conflict('Слот уже забронирован', 'SLOT_UNAVAILABLE');
        }

        const reserved = await tx.slot.updateMany({
          where: { id: slot.id, status: 'AVAILABLE' },
          data: { status: 'BOOKED' },
        });

        if (reserved.count === 0) {
          throw conflict('Слот уже забронирован', 'SLOT_UNAVAILABLE');
        }

        const activeSubscription = await tx.subscription.findFirst({
          where: {
            userId,
            isActive: true,
            validFrom: { lte: now },
            validUntil: { gt: now },
          },
          orderBy: { discount: 'desc' },
        });

        const discountPercent = activeSubscription?.discount ?? 0;
        const basePrice = calculateBasePrice(
          slot.venue.pricePerHour,
          slot.startTime,
          slot.endTime
        );
        const totalPrice = applyDiscount(basePrice, discountPercent);

        return tx.booking.create({
          data: {
            userId,
            slotId: slot.id,
            basePrice,
            discountPercent,
            totalPrice,
            notes: input.notes ?? null,
          },
          include: bookingInclude,
        });
      });

      bookingsCreatedTotal.inc();
      broadcastEvent('booking_updated', {
        bookingId: booking.id,
        slotId: booking.slotId,
        venueId: booking.slot.venue.id,
        status: booking.status,
        paymentStatus: booking.paymentStatus,
        action: 'created',
      });
      broadcastEvent('slot_updated', {
        slotId: booking.slotId,
        venueId: booking.slot.venue.id,
        status: 'BOOKED',
        action: 'booked',
      });

      return mapBooking(booking);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw conflict('Слот уже забронирован', 'SLOT_UNAVAILABLE');
      }
      throw error;
    }
  },

  async pay(id: string, actor: Actor): Promise<BookingDto> {
    const booking = await prisma.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });

    if (!booking) {
      throw notFound('Бронирование не найдено');
    }

    if (booking.userId !== actor.id && actor.role !== 'ADMIN') {
      throw forbidden('Нет доступа к чужому бронированию');
    }

    if (booking.status === 'CANCELLED') {
      throw conflict('Нельзя оплатить отменённое бронирование', 'BOOKING_CANCELLED');
    }

    if (booking.status === 'COMPLETED') {
      throw conflict('Бронирование уже завершено', 'BOOKING_COMPLETED');
    }

    if (booking.paymentStatus === 'PAID' && booking.status === 'CONFIRMED') {
      return mapBooking(booking);
    }

    if (booking.status !== 'PENDING') {
      throw conflict('Бронирование нельзя оплатить в текущем статусе', 'BOOKING_NOT_PAYABLE');
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: {
        status: 'CONFIRMED',
        paymentStatus: 'PAID',
        paymentId: `mock_${randomUUID()}`,
      },
      include: bookingInclude,
    });

    broadcastEvent('booking_updated', {
      bookingId: updated.id,
      slotId: updated.slotId,
      venueId: updated.slot.venue.id,
      status: updated.status,
      paymentStatus: updated.paymentStatus,
      action: 'paid',
    });

    return mapBooking(updated);
  },

  async cancel(
    id: string,
    actor: Actor,
    input: CancelBookingInput,
    isAdminAction = false
  ): Promise<BookingDto> {
    const updated = await prisma.$transaction(async (tx) => {
      const booking = await tx.booking.findUnique({
        where: { id },
        include: bookingInclude,
      });

      if (!booking) {
        throw notFound('Бронирование не найдено');
      }

      if (!isAdminAction && booking.userId !== actor.id && actor.role !== 'ADMIN') {
        throw forbidden('Нет доступа к чужому бронированию');
      }

      if (booking.status === 'CANCELLED') {
        throw conflict('Бронирование уже отменено', 'BOOKING_ALREADY_CANCELLED');
      }

      if (booking.status === 'COMPLETED') {
        throw conflict('Нельзя отменить завершённое бронирование', 'BOOKING_COMPLETED');
      }

      const now = getVenueNow();
      if (booking.slot.startTime.getTime() <= now.getTime()) {
        throw badRequest(
          'Нельзя отменить бронирование после начала слота',
          'CANCEL_TOO_LATE'
        );
      }

      const forceFullRefund = isAdminAction || actor.role === 'ADMIN';
      const refundPercent = calculateRefundPercent(booking.slot.startTime, now, forceFullRefund);
      const isPaid = booking.paymentStatus === 'PAID';
      const refundAmount = isPaid
        ? calculateRefundAmount(booking.totalPrice, refundPercent)
        : 0;
      const nextPaymentStatus = isPaid
        ? refundAmount > 0
          ? 'REFUNDED'
          : 'PAID'
        : booking.paymentStatus;

      const reason =
        input.reason?.trim() ||
        (isAdminAction ? 'Отменено администратором' : 'Отменено пользователем');

      await tx.booking.update({
        where: { id: booking.id },
        data: {
          status: 'CANCELLED',
          refundAmount,
          cancellationReason: reason,
          paymentStatus: nextPaymentStatus,
        },
      });

      await tx.slot.update({
        where: { id: booking.slotId },
        data: { status: 'AVAILABLE' },
      });

      return tx.booking.findUniqueOrThrow({
        where: { id: booking.id },
        include: bookingInclude,
      });
    });

    bookingsCancelledTotal.inc();
    broadcastEvent('booking_updated', {
      bookingId: updated.id,
      slotId: updated.slotId,
      venueId: updated.slot.venue.id,
      status: updated.status,
      paymentStatus: updated.paymentStatus,
      action: 'cancelled',
    });
    broadcastEvent('slot_updated', {
      slotId: updated.slotId,
      venueId: updated.slot.venue.id,
      status: 'AVAILABLE',
      action: 'released',
    });

    return mapBooking(updated);
  },

  async updateStatus(
    id: string,
    actor: Actor,
    input: UpdateBookingStatusInput
  ): Promise<BookingDto> {
    if (input.status === 'CANCELLED') {
      return this.cancel(id, actor, { reason: input.reason }, true);
    }

    const booking = await prisma.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });

    if (!booking) {
      throw notFound('Бронирование не найдено');
    }

    if (booking.status !== 'CONFIRMED') {
      throw conflict(
        'Завершить можно только подтверждённое бронирование',
        'INVALID_STATUS_TRANSITION'
      );
    }

    if (booking.slot.endTime.getTime() > getVenueNow().getTime()) {
      throw conflict(
        'Завершить бронирование можно только после окончания слота',
        'SLOT_NOT_FINISHED'
      );
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: { status: 'COMPLETED' },
      include: bookingInclude,
    });

    broadcastEvent('booking_updated', {
      bookingId: updated.id,
      slotId: updated.slotId,
      venueId: updated.slot.venue.id,
      status: updated.status,
      paymentStatus: updated.paymentStatus,
      action: 'completed',
    });

    return mapBooking(updated);
  },
};
