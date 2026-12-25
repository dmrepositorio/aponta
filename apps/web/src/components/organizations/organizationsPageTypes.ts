export interface OrganizationAddress {
  id: string;
  zipCode?: string | null;
  street?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
  complement?: string | null;
}

export interface OrganizationContact {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  type?: string | null;
}

export interface ServiceDeskRef {
  id: string;
  name: string;
}

export interface AgentGroup {
  id: string;
  name: string;
  active: boolean;
  members: { id: string; name: string; email: string }[];
}

export interface Organization {
  id: string;
  name: string;
  acronym?: string | null;
  legalName?: string | null;
  cnpj?: string | null;
  cpf?: string | null;
  documentType?: 'CNPJ' | 'CPF' | null;
  municipalRegistration?: string | null;
  stateRegistration?: string | null;
  active?: boolean;
  serviceType?: string | null;
  healthStatus?: string | null;
  workFolder?: string | null;
  notes?: string | null;
  visibleToClients?: boolean;
  quarterlyBilling?: boolean;
  billingEmails?: string | null;
  billingDueDay?: number | null;
  billingMethod?: string | null;
  billingNotes?: string | null;
  _count?: { users: number };
}

export interface OrganizationDetail extends Organization {
  users: OrganizationUser[];
  addresses: OrganizationAddress[];
  contacts: OrganizationContact[];
  serviceDesks: ServiceDeskRef[];
  agentGroups: AgentGroup[];
}

export interface OrganizationUser {
  id: string;
  name: string;
  email: string;
  role: string;
  organizationId: string | null;
}

export interface CnpjLookupResult {
  cnpj: string;
  legalName: string;
  tradeName: string | null;
  address: {
    zipCode: string | null;
    street: string | null;
    neighborhood: string | null;
    city: string | null;
    state: string | null;
    complement: string | null;
  };
}

export interface GeneralDraft {
  acronym: string;
  legalName: string;
  name: string;
}

export interface PendingConfirm {
  title: string;
  message: string;
  variant: 'warning' | 'danger';
  onConfirm: () => void;
}

export type OrganizationDetailTab =
  'general' | 'users' | 'resources' | 'relationships' | 'billing';

export interface OrganizationProfileDraft {
  serviceType: string;
  healthStatus: string;
}

export interface OrganizationBillingDraft {
  quarterlyBilling?: boolean;
  billingEmails?: string;
  billingDueDay?: number | string;
  billingMethod?: string;
  billingNotes?: string;
}

/** O que as partes do detalhe usam de uma mutação da página; o `useMutation` continua na página para o estado dela sobreviver à troca de aba. */
export interface OrganizationMutation<Variables> {
  isPending: boolean;
  mutate: (variables: Variables, options?: { onSuccess?: () => void }) => void;
}
