export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST', details?: unknown) =>
  new ApiError(400, code, message, details);

export const unauthorized = (message = 'Требуется авторизация') =>
  new ApiError(401, 'UNAUTHORIZED', message);

export const forbidden = (message = 'Недостаточно прав для выполнения операции') =>
  new ApiError(403, 'FORBIDDEN', message);

export const notFound = (message = 'Ресурс не найден') => new ApiError(404, 'NOT_FOUND', message);

export const conflict = (message: string, code = 'CONFLICT') => new ApiError(409, code, message);
