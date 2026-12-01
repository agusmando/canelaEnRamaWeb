import { toast } from 'sonner';
import { ApiError, getErrorMessage } from '../api/client';

export function showError(error: unknown, fallback = 'No pudimos completar la solicitud.') {
  const message = typeof error === 'string' ? error : getErrorMessage(error);
  const finalMessage = message || fallback;
  // Solo sugerir reintentar cuando el problema es del servidor o la red:
  // en un 4xx (datos inválidos, sin stock, etc.) reintentar no cambia nada.
  const status =
    error instanceof ApiError
      ? error.status
      : typeof error === 'object' && error && 'status' in error && typeof error.status === 'number'
        ? error.status
        : 0;
  const retryable = status === 0 || status >= 500;
  toast.error(finalMessage, {
    description: retryable ? 'Intentá nuevamente en unos segundos.' : undefined,
    duration: 5000,
  });
  return finalMessage;
}

export function showSuccess(message: string, description?: string) {
  toast.success(message, { description, duration: 3500 });
}
