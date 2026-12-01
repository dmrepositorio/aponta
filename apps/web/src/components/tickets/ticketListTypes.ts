// Tipos que a TicketList passa às partes (barra, tabela e cartões) (issue 649, divisão da TicketList
// sem mudar comportamento).
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import type { Ticket } from '../../hooks/useTickets';

export type TicketListSort = { field?: string; dir: 'asc' | 'desc' };

export type TicketListOpenProps = (ticket: Ticket) => {
  tabIndex: number;
  'aria-keyshortcuts': string;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  onClick: (event: MouseEvent<HTMLElement>) => void;
};

export type TicketListGroupHeaderRenderer = (
  groupKey: string,
  count: number,
  isExpanded: boolean,
) => ReactNode;
