import type { QueryClient } from '@tanstack/react-query';
// A chave parcial atinge todas as páginas enriquecidas e mantém atalhos e detalhes intactos.
export function refreshTicketIndicators(client: QueryClient) {
  return client.invalidateQueries({
    queryKey: ['tickets', { includeIndicators: 'true' }],
  });
}
