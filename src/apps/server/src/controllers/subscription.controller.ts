import type { Request, Response } from 'express';
import { subscriptionService } from '../services/subscription.service';
import { sendSuccess } from '../utils/response';

export const subscriptionController = {
  async getMy(req: Request, res: Response) {
    const result = await subscriptionService.getMy(req.user!.id);
    sendSuccess(res, result);
  },

  async create(req: Request, res: Response) {
    const subscription = await subscriptionService.create(req.user!.id, req.body);
    sendSuccess(res, subscription, 201);
  },

  async listAll(req: Request, res: Response) {
    const query = req.query as unknown as Parameters<typeof subscriptionService.listAll>[0];
    const result = await subscriptionService.listAll(query);
    sendSuccess(res, result);
  },
};
