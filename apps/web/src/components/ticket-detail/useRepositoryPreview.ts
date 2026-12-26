import { useCallback, useRef } from 'react';
import { api } from '../../lib/api';
export interface RepositoryPreview {
  name: string;
  owner: string;
  template: string;
  private: true;
  confirmationId: string;
  prefix?: string;
  acronym?: string;
  specialty?: string | null;
}
export const requestOptions = { timeout: 60_000 };

export function useRepositoryPreview(endpoint: string) {
  // O servidor revoga a prévia anterior ao finalizar cada consulta. Mesmo após
  // cancelar o diálogo, espere a consulta em curso antes de solicitar outra.
  const queue = useRef(Promise.resolve());
  return useCallback(
    (specialty?: string, signal?: AbortSignal) => {
      const result = queue.current.then(async () => {
        signal?.throwIfAborted();
        const response = await api.post<RepositoryPreview>(
          endpoint + '/preview',
          specialty === undefined ? {} : { specialty },
          requestOptions,
        );
        return response.data;
      });
      queue.current = result.then(
        () => undefined,
        () => undefined,
      );
      return result;
    },
    [endpoint],
  );
}
