import { EzFieldset } from '../ds/EzFieldset';
import { Controller } from 'react-hook-form';
import type { Control, FieldErrors } from 'react-hook-form';
import type { TicketPriority } from '../../hooks/useTickets';
import { priorityLabels } from './TicketCard';
import type { CatalogItem } from '../../pages/CreateTicketPage';
import type { TicketFormValues } from './TicketForm';
import { EzSearch } from '../ds/EzSearch';
import { EzComboBox } from '../ds/EzComboBox';

// Primeira faixa do formulário de chamado (Cliente, Solicitante, Mesa, Prioridade), separada do
// TicketForm para o arquivo caber numa leitura (issue 637). Só desenha: as opções já chegam filtradas
// pelo TicketForm, que guarda o estado do formulário e decide quais mesas e prioridades valem.
// A issue vai sem cerquilha porque scripts/check_tickets_palette.py lê cerquilha + 3 dígitos como cor.
interface TicketFormClassificationFieldsProps {
  control: Control<TicketFormValues>;
  errors: FieldErrors<TicketFormValues>;
  orgOptions: { label: string; value: string }[];
  requesterOptions: { label: string; value: string }[];
  availableDesks: { id: string; name: string; displayName?: string | null }[];
  availablePriorities: { ticketPriority: TicketPriority; label?: string }[];
  /** Usuário com papel CLIENT: Cliente e Solicitante ficam travados nele. */
  isClientRole: boolean;
  disabled?: boolean;
  catalogOverride?: CatalogItem | null;
  lockedOrganizationId?: string;
  organizationHint?: string;
}

export function TicketFormClassificationFields({
  control,
  errors,
  orgOptions,
  requesterOptions,
  availableDesks,
  availablePriorities,
  isClientRole,
  disabled = false,
  catalogOverride,
  lockedOrganizationId,
  organizationHint,
}: TicketFormClassificationFieldsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 pb-6 border-b border-gray-100">
      <EzFieldset
        legend="Quem solicita"
        className="md:col-span-2"
        fieldsClassName="md:grid-cols-2 md:gap-6"
      >
        <Controller
          name="organizationId"
          control={control}
          render={({ field }) => (
            <EzSearch
              id="ticket-organization"
              label="Cliente"
              placeholder="Buscar cliente..."
              options={orgOptions}
              value={field.value || null}
              onChange={(value) => field.onChange(value ?? '')}
              hasError={!!errors.organizationId}
              message={errors.organizationId?.message ?? organizationHint}
              disabled={disabled || isClientRole || !!lockedOrganizationId}
            />
          )}
        />

        <Controller
          name="requesterId"
          control={control}
          render={({ field }) => (
            <EzSearch
              id="ticket-requester"
              label="Solicitante"
              placeholder="Buscar usuário..."
              options={requesterOptions}
              value={field.value || null}
              onChange={(value) => field.onChange(value ?? '')}
              hasError={!!errors.requesterId}
              message={errors.requesterId?.message}
              disabled={disabled || isClientRole}
            />
          )}
        />
      </EzFieldset>
      <EzFieldset
        legend="Atendimento"
        className="md:col-span-2"
        fieldsClassName="md:grid-cols-2 md:gap-6"
      >
        <Controller
          name="serviceDeskId"
          control={control}
          render={({ field }) => (
            <EzComboBox
              id="ticket-service-desk"
              label="Mesa"
              searchPlaceholder="Buscar mesa..."
              value={field.value}
              onChange={field.onChange}
              hasError={!!errors.serviceDeskId}
              message={errors.serviceDeskId?.message}
              required
              disabled={disabled || !!catalogOverride}
            >
              <option value="">Selecione uma mesa</option>
              {availableDesks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.displayName || d.name}
                </option>
              ))}
            </EzComboBox>
          )}
        />
        <Controller
          name="priority"
          control={control}
          render={({ field }) => (
            <EzComboBox
              id="ticket-priority"
              label="Prioridade"
              value={field.value}
              onChange={field.onChange}
              hasError={!!errors.priority}
              message={errors.priority?.message}
              disabled={disabled || !!catalogOverride}
            >
              {availablePriorities.map((p) => (
                <option key={p.ticketPriority} value={p.ticketPriority}>
                  {p.label ?? priorityLabels[p.ticketPriority]}
                </option>
              ))}
            </EzComboBox>
          )}
        />
      </EzFieldset>
    </div>
  );
}
