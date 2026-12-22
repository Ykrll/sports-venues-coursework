import { Prisma, type Subscription, type SubscriptionType } from '@prisma/client';
import type { z } from 'zod';
import { prisma } from '../lib/prisma';
import { broadcastEvent } from '../lib/ws';
import { buildPagination, type PaginatedData } from '../utils/response';
import type {
  createSubscriptionSchema,
  listSubscriptionsQuerySchema,
} from '../schemas/subscription.schemas';

type CreateSubscriptionInput = z.infer<typeof createSubscriptionSchema>;
type ListSubscriptionsQuery = z.infer<typeof listSubscriptionsQuerySchema>;

const subscriptionInclude = {
  user: { select: { id: true, name: true, email: true } },
} satisfies Prisma.SubscriptionInclude;

type SubscriptionWithUser = Prisma.SubscriptionGetPayload<{
  include: typeof subscriptionInclude;
}>;

const PLAN_CONFIG: Record<SubscriptionType, { discount: number; days: number }> = {
  MONTHLY: { discount: 10, days: 30 },
  YEARLY: { discount: 20, days: 365 },
};

export function mapSubscription(subscription: SubscriptionWithUser, now = new Date()) {
  return {
    id: subscription.id,
    userId: subscription.userId,
    type: subscription.type,
    discount: subscription.discount,
    validFrom: subscription.validFrom,
    validUntil: subscription.validUntil,
    isActive:
      subscription.isActive &&
      subscription.validFrom.getTime() <= now.getTime() &&
      subscription.validUntil.getTime() > now.getTime(),
    user: subscription.user,
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}

export type SubscriptionDto = ReturnType<typeof mapSubscription>;

function mapSubscriptionWithoutUser(subscription: Subscription, now = new Date()) {
  return {
    id: subscription.id,
    userId: subscription.userId,
    type: subscription.type,
    discount: subscription.discount,
    validFrom: subscription.validFrom,
    validUntil: subscription.validUntil,
    isActive:
      subscription.isActive &&
      subscription.validFrom.getTime() <= now.getTime() &&
      subscription.validUntil.getTime() > now.getTime(),
    createdAt: subscription.createdAt,
    updatedAt: subscription.updatedAt,
  };
}

export const subscriptionService = {
  async getMy(userId: string) {
    const now = new Date();
    const subscriptions = await prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    const items = subscriptions.map((subscription) =>
      mapSubscriptionWithoutUser(subscription, now)
    );
    const active = items.find((item) => item.isActive) ?? null;

    return { items, active };
  },

  async create(userId: string, input: CreateSubscriptionInput) {
    const config = PLAN_CONFIG[input.type];
    const now = new Date();
    const validUntil = new Date(now.getTime() + config.days * 24 * 60 * 60 * 1000);

    const subscription = await prisma.$transaction(async (tx) => {
      await tx.subscription.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });

      return tx.subscription.create({
        data: {
          userId,
          type: input.type,
          discount: config.discount,
          validFrom: now,
          validUntil,
          isActive: true,
        },
        include: subscriptionInclude,
      });
    });

    broadcastEvent('subscription_updated', {
      userId,
      subscriptionId: subscription.id,
      action: 'created',
    });

    return mapSubscription(subscription, now);
  },

  async listAll(
    query: ListSubscriptionsQuery
  ): Promise<PaginatedData<SubscriptionDto>> {
    const now = new Date();
    const [total, subscriptions] = await prisma.$transaction([
      prisma.subscription.count(),
      prisma.subscription.findMany({
        include: subscriptionInclude,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return {
      items: subscriptions.map((subscription) => mapSubscription(subscription, now)),
      pagination: buildPagination(query.page, query.limit, total),
    };
  },
};
