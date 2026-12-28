import { useEffectivePermissions } from '../../hooks/usePermissions';
import { EzAlert } from '../ds';
import { CommentForm } from './CommentForm';

/**
 * Resposta na aba Comunicação. A API só publica para quem tem VIEW_ADD_INTERNAL_COMMUNICATION, e o
 * cliente escrevia a mensagem para depois receber uma falha (issue 904). Se o produto decidir que o
 * cliente responde pelo portal, a mudança começa na permissão do POST, em comments.controller.ts.
 */
export function TicketReplyPanel({ ticketId }: { ticketId: string }) {
  const { data: perms } = useEffectivePermissions();
  // Enquanto /auth/me carrega o formulário fica, para não piscar para a equipe; a API é quem barra.
  const canReply =
    !perms ||
    (!perms.isRbacPermissionOnly && perms.isAdmin) ||
    perms.permissions.includes('VIEW_ADD_INTERNAL_COMMUNICATION');

  if (!canReply) {
    return (
      <EzAlert variant="info">
        Seu perfil pode ler as respostas da equipe, mas não pode responder por
        esta tela.
      </EzAlert>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-[15px] font-semibold text-gray-900">
        Enviar resposta para o cliente
      </h3>
      <CommentForm ticketId={ticketId} />
    </div>
  );
}
