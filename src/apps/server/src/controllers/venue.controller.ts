import type { Request, Response } from 'express';
import { venueService } from '../services/venue.service';
import { forbidden } from '../utils/errors';
import { sendSuccess } from '../utils/response';

export const venueController = {
  async list(req: Request, res: Response) {
    const query = req.query as unknown as Parameters<typeof venueService.list>[0];
    if (query.includeInactive && req.user?.role !== 'ADMIN') {
      throw forbidden('Просмотр неактивных площадок доступен только администратору');
    }
    const result = await venueService.list(query);
    sendSuccess(res, result);
  },

  async getById(req: Request, res: Response) {
    const includeInactive =
      req.query.includeInactive === 'true' && req.user?.role === 'ADMIN';
    const venue = await venueService.getById(req.params.id, includeInactive);
    sendSuccess(res, venue);
  },

  async create(req: Request, res: Response) {
    const venue = await venueService.create(req.body);
    sendSuccess(res, venue, 201);
  },

  async update(req: Request, res: Response) {
    const venue = await venueService.update(req.params.id, req.body);
    sendSuccess(res, venue);
  },

  async remove(req: Request, res: Response) {
    const result = await venueService.remove(req.params.id);
    sendSuccess(res, result);
  },
};
