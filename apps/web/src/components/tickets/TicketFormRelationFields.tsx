import type { Dispatch, SetStateAction } from 'react';
import { Controller } from 'react-hook-form';
import type { Control } from 'react-hook-form';
import type { TicketFormValues } from './TicketForm';
import { EzFieldset, EzSearch, EzMultiSelect } from '../ds';

// Faixa de vínculos do chamado (Ticket Pai, Seguidores), separada do TicketForm para o arquivo
// caber numa leitura (issue 637). A busca remota do Ticket Pai (texto, debounce e pai escolhido) fica
// no TicketForm: aqui só chegam as opções e os setters.
// A issue vai sem cerquilha porque scripts/check_tickets_palette.py lê cerquilha + 3 dígitos como cor.
interface TicketFormRelationFieldsProps {
  control: Control<TicketFormValues>;
  ticketOptions: { label: string; value: string }[];
  followerOptions: { label: string; value: string }[];
  setParentSearch: (search: string) => void;
  setSelectedParent: Dispatch<
    SetStateAction<{ label: string; value: string } | null>
  >;
}

export function TicketFormRelationFields({
  control,
  ticketOptions,
  followerOptions,
  setParentSearch,
  setSelectedParent,
}: TicketFormRelationFieldsProps) {
  return (
    <EzFieldset
      legend="Vínculos opcionais"
      className="border-b border-gray-100 pb-6"
      fieldsClassName="md:grid-cols-2 md:gap-6"
    >
      <Controller
        name="parentProtocol"
        control={control}
        render={({ field }) => (
          <EzSearch
            id="ticket-parent"
            label="Ticket Pai (Opcional)"
            placeholder="Buscar ticket existente..."
            options={ticketOptions}
            value={field.value}
            onSearchChange={setParentSearch}
            onChange={(value) => {
              field.onChange(value == null ? undefined : String(value));
              setSelectedParent(
                ticketOptions.find(
                  (option) => String(option.value) === String(value),
                ) ?? null,
              );
            }}
          />
        )}
      />

      <Controller
        name="followersIds"
        control={control}
        render={({ field }) => (
          <EzMultiSelect
            label="Seguidores"
            placeholder="Adicionar seguidores..."
            options={followerOptions}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
    </EzFieldset>
  );
}
