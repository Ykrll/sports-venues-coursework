import type { Request, Response } from 'express';
import { bookingService } from '../services/booking.service';
import { sendSuccess } from '../utils/response';

export const bookingController = {
  async list(req: Request, res: Response) {
    const query = req.query as unknown as Parameters<typeof bookingService.list>[1];
    const result = await bookingService.list(
      { id: req.user!.id, role: req.user!.role },
      query
    );
    sendSuccess(res, result);
  },

  async getById(req: Request, res: Response) {
    const booking = await bookingService.getById(req.params.id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    sendSuccess(res, booking);
  },

  async create(req: Request, res: Response) {
    const booking = await bookingService.create(req.user!.id, req.body);
    sendSuccess(res, booking, 201);
  },

  async pay(req: Request, res: Response) {
    const booking = await bookingService.pay(req.params.id, {
      id: req.user!.id,
      role: req.user!.role,
    });
    sendSuccess(res, booking);
  },

  async cancel(req: Request, res: Response) {
    const booking = await bookingService.cancel(
      req.params.id,
      { id: req.user!.id, role: req.user!.role },
      req.body
    );
    sendSuccess(res, booking);
  },

  async updateStatus(req: Request, res: Response) {
    const booking = await bookingService.updateStatus(
      req.params.id,
      { id: req.user!.id, role: req.user!.role },
      req.body
    );
    sendSuccess(res, booking);
  },
};
