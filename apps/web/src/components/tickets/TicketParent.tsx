import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Unlink, Link2, GitFork, AlertCircle } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { Ticket } from '../../hooks/useTickets';
import { TicketStatusTag } from './TicketTags';
import { EzButton, EzTextInput } from '../ds';

export function TicketParentChild({ ticket }: { ticket: Ticket }) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isAgentOrAdmin = ['AGENT', 'AGENT_MASTER', 'ADMIN'].includes(
    user?.role as string,
  );

  const [parentProtocol, setParentProtocol] = useState('');
  const [isEditing, setIsEditing] = useState(false);

  const mutation = useMutation({
    mutationFn: (protocol: string | null) =>
      api.patch(`/tickets/${ticket.id}/parent`, { parentProtocol: protocol }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets', ticket.id] });
      setIsEditing(false);
      setParentProtocol('');
    },
  });

  const isChild = !!ticket.parentTicketId;
  const hasChildren = ticket.subTickets && ticket.subTickets.length > 0;

  if (!isAgentOrAdmin) return null;

  return (
    <section className="space-y-2 border-t border-gray-200 pt-2">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          {hasChildren ? (
            <GitFork className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Link2 className="h-4 w-4" aria-hidden="true" />
          )}
          Agrupamento<span className="sr-only"> de chamados</span>
        </h2>
        {!isChild && !hasChildren && !isEditing && (
          <>
            <span className="sr-only">Este chamado não está vinculado.</span>
            <EzButton
              type="button"
              variant="tertiary"
              size="small"
              onClick={() => setIsEditing(true)}
            >
              Vincular<span className="sr-only"> a um chamado pai</span>
            </EzButton>
          </>
        )}
      </header>

      {isChild && ticket.parentTicket && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="rounded border border-gray-200 bg-surface px-2 py-1 font-mono text-xs font-bold text-brand-600">
              {ticket.parentTicket.protocol}
            </span>
            <a
              href={`/tickets/${ticket.parentTicket.id}`}
              className="min-w-0 break-words text-sm font-medium text-brand-600 hover:underline"
            >
              {ticket.parentTicket.title}
            </a>
            <TicketStatusTag status={ticket.parentTicket.status} />
          </div>
          <EzButton
            type="button"
            variant="tertiary"
            size="small"
            leftIcon={Unlink}
            onClick={() => mutation.mutate(null)}
            disabled={mutation.isPending}
            className="!text-red-600 hover:!text-red-700"
          >
            Desvincular
          </EzButton>
        </div>
      )}

      {!isChild && (isEditing || hasChildren) && (
        <div className="space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate(parentProtocol);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <EzTextInput
                id="parent-protocol"
                className="[&_input]:pl-9"
                aria-label="Protocolo do chamado pai"
                placeholder="Digite o protocolo e tecle Enter"
                value={parentProtocol}
                onChange={(e) => setParentProtocol(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            {mutation.isError && (
              <AlertCircle
                className="h-5 w-5 text-red-500"
                aria-label="Erro ao vincular"
              />
            )}
          </form>

          {hasChildren && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
                Este é o Chamado Pai de {ticket.subTickets?.length || 0}{' '}
                Solicitações:
              </h3>
              <ul className="space-y-2">
                {ticket.subTickets?.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex flex-col gap-1 rounded-lg border border-gray-200 bg-surface p-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <a
                          href={`/tickets/${sub.id}`}
                          className="shrink-0 font-mono text-xs font-bold text-gray-500 transition-colors hover:text-brand-600"
                        >
                          {sub.protocol}
                        </a>
                        <span className="max-w-[200px] truncate font-medium text-gray-900 sm:max-w-md">
                          {sub.title}
                        </span>
                      </div>
                      <TicketStatusTag status={sub.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
