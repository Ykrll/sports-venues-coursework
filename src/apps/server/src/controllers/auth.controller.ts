import type { Request, Response } from 'express';
import { authService } from '../services/auth.service';
import { sendSuccess } from '../utils/response';

export const authController = {
  async register(req: Request, res: Response) {
    const result = await authService.register(req.body);
    sendSuccess(res, result, 201);
  },

  async login(req: Request, res: Response) {
    const result = await authService.login(req.body);
    sendSuccess(res, result);
  },

  async me(req: Request, res: Response) {
    const user = await authService.getMe(req.user!.id);
    sendSuccess(res, user);
  },

  async updateMe(req: Request, res: Response) {
    const user = await authService.updateProfile(req.user!.id, req.body);
    sendSuccess(res, user);
  },

  async changePassword(req: Request, res: Response) {
    const result = await authService.changePassword(req.user!.id, req.body);
    sendSuccess(res, result);
  },
};
