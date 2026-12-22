import type { Request, Response } from 'express';
import { reviewService } from '../services/review.service';
import { sendSuccess } from '../utils/response';

export const reviewController = {
  async list(req: Request, res: Response) {
    const query = req.query as unknown as Parameters<typeof reviewService.list>[0];
    const result = await reviewService.list(query);
    sendSuccess(res, result);
  },

  async stats(req: Request, res: Response) {
    const venueId =
      typeof req.query.venueId === 'string' && req.query.venueId.length > 0
        ? req.query.venueId
        : undefined;
    const result = await reviewService.stats(venueId);
    sendSuccess(res, result);
  },

  async create(req: Request, res: Response) {
    const review = await reviewService.create(req.user!.id, req.body);
    sendSuccess(res, review, 201);
  },

  async update(req: Request, res: Response) {
    const review = await reviewService.update(req.params.id, req.user!.id, req.body);
    sendSuccess(res, review);
  },

  async remove(req: Request, res: Response) {
    const result = await reviewService.remove(req.params.id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    sendSuccess(res, result);
  },
};
