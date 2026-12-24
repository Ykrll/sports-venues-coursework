import type { Request, Response } from 'express';
import { slotService } from '../services/slot.service';
import { sendSuccess } from '../utils/response';

export const slotController = {
  async list(req: Request, res: Response) {
    const query = req.query as unknown as Parameters<typeof slotService.list>[0];
    const result = await slotService.list(query, {
      includeInactive: req.user?.role === 'ADMIN',
    });
    sendSuccess(res, result);
  },

  async getById(req: Request, res: Response) {
    const slot = await slotService.getById(req.params.id, {
      includeInactive: req.user?.role === 'ADMIN',
    });
    sendSuccess(res, slot);
  },

  async create(req: Request, res: Response) {
    const slot = await slotService.create(req.body);
    sendSuccess(res, slot, 201);
  },

  async bulkCreate(req: Request, res: Response) {
    const result = await slotService.bulkCreate(req.body);
    sendSuccess(res, result, 201);
  },

  async update(req: Request, res: Response) {
    const slot = await slotService.update(req.params.id, req.body);
    sendSuccess(res, slot);
  },

  async remove(req: Request, res: Response) {
    const result = await slotService.remove(req.params.id);
    sendSuccess(res, result);
  },
};
