import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { EzAlert, EzSpinner, EzTag } from '../ds';
import { formatDateTime } from '../../lib/formatDateTime';
import { RichContentView } from './RichContentView';
import { AttachmentLinks } from './AttachmentLinks';
import type { LinkedAttachment } from '../../hooks/useWorklogs';

export interface TicketComment {
  id: string;
  content: string;
  isInternal: boolean;
  ticketId: string;
  authorId: string;
  /** Nulo/ausente: comentário sem autor resolvido (exibido como "Sistema"). */
  author?: TicketCommentAuthor | null;
  /** Arquivos enviados junto do apontamento que gerou a resposta (issue 732). */
  attachments?: LinkedAttachment[];
  createdAt: string;
}

export interface TicketCommentAuthor {
  id: string;
  /** Nulo quando a API oculta o nome da equipe para o leitor CLIENT. */
  name: string | null;
  role: 'ADMIN' | 'AGENT_MASTER' | 'AGENT' | 'CLIENT_MASTER' | 'CLIENT';
  /** Classificação para o selo: 'CLIENT' ou 'TEAM' (issue 559). Derivado do role pelo servidor. */
  authorKind: 'CLIENT' | 'TEAM';
}

function authorRoleLabel(author: TicketCommentAuthor | null | undefined) {
  if (!author) return 'Sistema';
  return author.authorKind === 'CLIENT' ? 'Cliente' : 'Equipe';
}

export const commentsQueryKey = (ticketId: string) =>
  ['tickets', ticketId, 'comments'] as const;

interface TicketCommentsProps {
  ticketId: string;
}

/**
 * Comment timeline for a ticket. The server already scopes visibility —
 * CLIENT callers never receive `isInternal: true` comments (Task 6) — so no
 * client-side filtering is applied: everything the API returns is rendered,
 * and internal notes simply get an "Internal note" badge.
 */
export function TicketComments({ ticketId }: TicketCommentsProps) {
  const { data, isLoading, isError } = useQuery({
    queryKey: commentsQueryKey(ticketId),
    queryFn: async () => {
      const { data } = await api.get<TicketComment[]>(
        `/tickets/${ticketId}/comments`,
      );
      return data;
    },
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <EzSpinner label="Carregando comentários…" />
      </div>
    );
  }

  if (isError) {
    return (
      <EzAlert variant="error" role="alert">
        Falha ao carregar os comentários. Tente novamente.
      </EzAlert>
    );
  }

  const comments = data ?? [];
  if (comments.length === 0) {
    return <p className="text-sm text-gray-500">Nenhum comentário ainda.</p>;
  }

  return (
    <ul className="space-y-3">
      {comments.map((comment) => (
        <li
          key={comment.id}
          className="space-y-2 rounded-lg border border-gray-200 bg-surface p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-2">
              {comment.author?.name && (
                <span className="text-sm font-medium text-gray-900">
                  {comment.author.name}
                </span>
              )}
              <EzTag label={authorRoleLabel(comment.author)} variant="gray" />
              <span className="text-xs text-gray-500">
                {formatDateTime(comment.createdAt)}
              </span>
            </span>
            {comment.isInternal && (
              <EzTag label="Nota interna" variant="petroleum" />
            )}
          </div>
          <div className="text-sm text-gray-900">
            <RichContentView content={comment.content} />
            <AttachmentLinks attachments={comment.attachments} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default TicketComments;
