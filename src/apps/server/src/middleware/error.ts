import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { ApiError } from '../utils/errors';
import { logger } from '../config/logger';
import { formatZodError } from './validate';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  return next(
    new ApiError(404, 'ROUTE_NOT_FOUND', `Маршрут ${req.method} ${req.originalUrl} не найден`)
  );
}

export function errorHandler(
  error: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) {
    return;
  }

  const requestId = (req as Request & { id?: string }).id;

  if (error instanceof ApiError) {
    res.status(error.status).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Проверьте правильность заполнения полей',
        details: formatZodError(error),
      },
    });
    return;
  }

  if (error instanceof SyntaxError && 'body' in error) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Некорректный JSON в теле запроса',
      },
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'Запись с такими уникальными данными уже существует',
        },
      });
      return;
    }
    if (error.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', message: 'Запись не найдена' },
      });
      return;
    }
    if (error.code === 'P2003') {
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'Операция нарушает целостность связанных данных',
        },
      });
      return;
    }
  }

  logger.error({ error, requestId, method: req.method, url: req.originalUrl }, 'Необработанная ошибка');
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Внутренняя ошибка сервера',
    },
  });
}
