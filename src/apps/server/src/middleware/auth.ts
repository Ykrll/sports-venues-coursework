import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { verifyToken } from '../utils/jwt';
import { unauthorized } from '../utils/errors';

async function resolveUserFromHeader(authorization: string | undefined) {
  if (!authorization || !authorization.startsWith('Bearer ')) {
    return null;
  }

  const token = authorization.slice(7).trim();
  if (!token || token === 'undefined' || token === 'null') {
    return null;
  }

  let payload;
  try {
    payload = verifyToken(token);
  } catch {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, email: true, name: true, role: true },
  });

  return user;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authorization = req.headers.authorization;
    if (!authorization || !authorization.startsWith('Bearer ')) {
      return next(unauthorized('Требуется авторизация: передайте JWT-токен в заголовке Authorization'));
    }

    const user = await resolveUserFromHeader(authorization);
    if (!user) {
      return next(unauthorized('Недействительный или истёкший токен'));
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const user = await resolveUserFromHeader(req.headers.authorization);
    if (user) {
      req.user = user;
    }
    return next();
  } catch {
    return next();
  }
}
