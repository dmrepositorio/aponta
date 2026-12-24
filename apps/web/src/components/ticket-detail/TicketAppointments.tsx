import { useState } from 'react';
import { CalendarPlus, CalendarDays } from 'lucide-react';
import { useAppointments, type Appointment } from '../../hooks/useAppointments';
import type { Ticket } from '../../hooks/useTickets';
import { EzAlert, EzButton, EzSpinner } from '../ds';
import { AppointmentModal } from '../schedule/AppointmentModal';

const period = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'medium',
  timeStyle: 'short',
});
const kinds = {
  AGENDA: 'Compromisso',
  VACATION: 'Férias',
  ABSENCE: 'Ausência',
};

function AppointmentList({ entries }: { entries: Appointment[] }) {
  if (!entries.length)
    return (
      <p className="rounded-control border border-dashed border-gray-200 p-6 text-center text-sm text-gray-600">
        Nenhum compromisso agendado para este chamado.
      </p>
    );
  return (
    <ul
      aria-label="Compromissos do chamado"
      className="divide-y divide-gray-200"
    >
      {entries.map((entry) => (
        <li key={entry.id} className="flex items-start gap-3 py-3 text-sm">
          <CalendarDays
            aria-hidden="true"
            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
          />
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <p className="font-medium text-gray-900">
              {period.formatRange(
                new Date(entry.startTime),
                new Date(entry.endTime),
              )}
            </p>
            <p className="text-gray-600">
              {kinds[entry.type]} ·{' '}
              <span>{entry.user?.name ?? 'Sem responsável'}</span>
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function TicketAppointments({
  ticket,
  canView,
  canCreate,
}: {
  ticket: Ticket;
  canView: boolean;
  canCreate: boolean;
}) {
  const schedule = useAppointments({ ticketId: ticket.id }, canView);
  // Uma atualização do chamado em segundo plano não deve apagar o formulário aberto.
  const [draftTicket, setDraftTicket] = useState<Ticket | null>(null);
  return (
    <section data-testid="tab-panel-compromissos" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-gray-900">Compromissos</h2>
        {canCreate && (
          <EzButton
            type="button"
            leftIcon={CalendarPlus}
            label="Novo compromisso"
            onClick={() => {
              schedule.createMutation.reset();
              setDraftTicket(ticket);
            }}
          />
        )}
      </div>
      {schedule.createMutation.isSuccess && (
        <EzAlert variant="success">Compromisso salvo na Agenda.</EzAlert>
      )}
      {!canView ? (
        <p className="text-sm text-gray-600">
          Seu perfil permite agendar, mas não consultar compromissos.
        </p>
      ) : schedule.isLoading ? (
        <EzSpinner label="Carregando compromissos…" />
      ) : schedule.isError ? (
        <div className="space-y-3">
          <EzAlert variant="error">
            Não foi possível consultar os compromissos.
          </EzAlert>
          <EzButton
            label="Tentar novamente"
            variant="secondary"
            onClick={() => void schedule.refetch()}
          />
        </div>
      ) : (
        <AppointmentList entries={schedule.appointments} />
      )}
      {canCreate && draftTicket && (
        <AppointmentModal
          isOpen
          fixedTicket={draftTicket}
          onClose={() => setDraftTicket(null)}
          onSave={async (input) => {
            if ('id' in input)
              throw new Error('Edite o compromisso pela Agenda.');
            await schedule.createMutation.mutateAsync({
              ...input,
              ticketId: ticket.id,
              type: 'AGENDA',
            });
          }}
        />
      )}
    </section>
  );
}
