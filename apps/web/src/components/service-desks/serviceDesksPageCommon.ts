// Tipos, esquema do formulário e campos do filtro da tela de Mesas, usados por mais de uma parte
// (issue 666).
import { z } from 'zod';
import type { EzDynamicFilterField } from '../ds/EzDynamicFilter';

export interface ServiceDesk {
  id: string;
  name: string;
  displayName?: string | null;
  description?: string | null;
  active?: boolean;
  acceptingNewTickets?: boolean;
  agents?: { id: string; name: string }[];
  organizations?: { id: string; name: string }[];
  organization?: { id: string; name: string } | null;
  slaCriticalResponseHours?: number | null;
  slaCriticalResolveHours?: number | null;
  slaHighResponseHours?: number | null;
  slaHighResolveHours?: number | null;
  slaMediumResponseHours?: number | null;
  slaMediumResolveHours?: number | null;
  slaLowResponseHours?: number | null;
  slaLowResolveHours?: number | null;
  defaultOpenStatus?: string;
  defaultClosedStatus?: string;
  reviewType?: string | null;
  reviewDeadlineDays?: number | null;
  priorities?: {
    id: string;
    ticketPriority: string;
    label: string;
    enabled: boolean;
  }[];
  ticketSections?: {
    id: string;
    key: string;
    enabled: boolean;
    sortOrder: number;
  }[];
  createdAt: string;
}

export interface DeleteSummary {
  deleted: number;
  failures: { id: string; name: string; message: string }[];
}

export const serviceDeskFormSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório'),
  displayName: z.string().trim().optional(),
  description: z.string().trim().optional(),
});

export type ServiceDeskStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

export type ServiceDeskFormValues = z.infer<typeof serviceDeskFormSchema>;

// Campos filtráveis dinamicamente (um por coluna da grade) - padrão Sankhya,
// mesmo modelo de OrganizationsPage.tsx (ORG_FILTER_FIELDS).
export const SERVICE_DESK_FILTER_FIELDS: EzDynamicFilterField[] = [
  { id: 'name', label: 'Nome', getValue: (d: ServiceDesk) => d.name },
  {
    id: 'displayName',
    label: 'Nome de exibição',
    getValue: (d: ServiceDesk) => d.displayName,
  },
  {
    id: 'status',
    label: 'Status',
    type: 'select',
    options: [
      { label: 'Ativa', value: 'Ativa' },
      { label: 'Inativa', value: 'Inativa' },
    ],
    getValue: (d: ServiceDesk) => (d.active === false ? 'Inativa' : 'Ativa'),
  },
  {
    id: 'accepting',
    label: 'Recebendo',
    type: 'select',
    options: [
      { label: 'Sim', value: 'Sim' },
      { label: 'Não', value: 'Não' },
    ],
    getValue: (d: ServiceDesk) =>
      d.acceptingNewTickets === false ? 'Não' : 'Sim',
  },
  {
    id: 'agents',
    label: 'Agentes',
    type: 'number',
    getValue: (d: ServiceDesk) => d.agents?.length ?? 0,
  },
];
