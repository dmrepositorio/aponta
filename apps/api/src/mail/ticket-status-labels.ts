import { TicketStatus } from '@prisma/client';

/**
 * Nome do status como o usuário o lê, para os e-mails. Mantenha igual a `statusLabels` da web
 * (TicketCard.tsx): são projetos separados, sem pacote comum. O Record obriga a incluir status novo.
 */
export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  OPEN: 'Aberto',
  IN_PROGRESS: 'Em Andamento',
  PENDING_CUSTOMER: 'Aguardando Cliente',
  ON_HOLD: 'Aguardando Terceiros',
  PENDING_SANKHYA: 'Aguardando Sankhya',
  PENDING_APPROVAL: 'Aguardando Aprovação',
  ESCALATED: 'Escalonado',
  RESOLVED: 'Resolvido',
  CLOSED: 'Fechado',
};
