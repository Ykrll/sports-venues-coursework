import axios from 'axios';

export function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { error?: { message?: string }; message?: string }
      | undefined;

    if (data?.error?.message) {
      return data.error.message;
    }
    if (data?.message) {
      return data.message;
    }
    if (error.code === 'ECONNABORTED') {
      return 'Превышено время ожидания ответа сервера';
    }
    if (!error.response) {
      return 'Не удалось подключиться к серверу. Проверьте, что API запущен.';
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function getValidationDetails(
  error: unknown
): Array<{ field: string; message: string }> {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { error?: { details?: Array<{ field: string; message: string }> } }
      | undefined;
    return data?.error?.details ?? [];
  }
  return [];
}
