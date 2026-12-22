import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodTypeAny } from 'zod';
import { ApiError } from '../utils/errors';

type ValidationSource = 'body' | 'query' | 'params';

export function validate(schema: ZodTypeAny, source: ValidationSource = 'body') {
  return (req: Request, _res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(
        new ApiError(400, 'VALIDATION_ERROR', 'Проверьте правильность заполнения полей', details)
      );
    }

    if (source === 'query') {
      req.query = result.data as Request['query'];
    } else if (source === 'params') {
      req.params = result.data as Request['params'];
    } else {
      req.body = result.data;
    }

    return next();
  };
}

export function formatZodError(error: ZodError) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
}
