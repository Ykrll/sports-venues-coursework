import { z } from 'zod';
import { paginationQuerySchema } from './common.schemas';

export const createSubscriptionSchema = z.object({
  type: z.enum(['MONTHLY', 'YEARLY'], {
    errorMap: () => ({ message: 'Тип абонемента должен быть MONTHLY или YEARLY' }),
  }),
});

export const listSubscriptionsQuerySchema = paginationQuerySchema;
