import type { User } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { comparePassword, hashPassword } from '../utils/password';
import { signToken } from '../utils/jwt';
import { badRequest, conflict, notFound, unauthorized } from '../utils/errors';
import type {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from '../schemas/auth.schemas';
import type { z } from 'zod';

type RegisterInput = z.infer<typeof registerSchema>;
type LoginInput = z.infer<typeof loginSchema>;
type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

async function buildAuthResponse(user: User) {
  return {
    user: sanitizeUser(user),
    token: signToken({ userId: user.id, email: user.email, role: user.role }),
  };
}

export const authService = {
  async register(input: RegisterInput) {
    const existing = await prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw conflict('Пользователь с таким email уже зарегистрирован', 'EMAIL_TAKEN');
    }

    const passwordHash = await hashPassword(input.password);
    const user = await prisma.user.create({
      data: {
        email: input.email,
        password: passwordHash,
        name: input.name,
        phone: input.phone ?? null,
      },
    });

    return buildAuthResponse(user);
  },

  async login(input: LoginInput) {
    const user = await prisma.user.findUnique({ where: { email: input.email } });
    if (!user) {
      throw unauthorized('Неверный email или пароль');
    }

    const isPasswordValid = await comparePassword(input.password, user.password);
    if (!isPasswordValid) {
      throw unauthorized('Неверный email или пароль');
    }

    return buildAuthResponse(user);
  },

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw notFound('Пользователь не найден');
    }
    return sanitizeUser(user);
  },

  async updateProfile(userId: string, input: UpdateProfileInput) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw notFound('Пользователь не найден');
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
    });

    return sanitizeUser(updated);
  },

  async changePassword(userId: string, input: ChangePasswordInput) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw notFound('Пользователь не найден');
    }

    const isCurrentValid = await comparePassword(input.currentPassword, user.password);
    if (!isCurrentValid) {
      throw badRequest('Текущий пароль указан неверно', 'INVALID_CURRENT_PASSWORD');
    }

    if (input.currentPassword === input.newPassword) {
      throw badRequest('Новый пароль должен отличаться от текущего', 'PASSWORD_NOT_CHANGED');
    }

    const passwordHash = await hashPassword(input.newPassword);
    await prisma.user.update({
      where: { id: userId },
      data: { password: passwordHash },
    });

    return { message: 'Пароль успешно изменён' };
  },
};
