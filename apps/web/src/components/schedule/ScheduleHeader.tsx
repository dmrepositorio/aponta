// Cabeçalho da Agenda: título, Novo Agendamento e Ações (issue 672).
import { Clock, Plus, User as UserIcon } from 'lucide-react';
import type { AppointmentType } from '../../hooks/useAppointments';
import { EzActionsButton, EzButton } from '../ds';

export function ScheduleHeader({
  canCreate,
  handleOpenCreate,
}: {
  canCreate: boolean;
  handleOpenCreate: (
    dateStr?: string,
    hour?: number,
    type?: AppointmentType,
  ) => void;
}) {
  return (
    <div className="flex flex-col gap-3 w-full">
      {/* Top Bar: Title & Ações Button */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Agenda</h1>
        </div>

        <div className="flex items-center gap-2">
          {canCreate && (
            <EzButton
              variant="primary"
              size="small"
              leftIcon={Plus}
              onClick={() => handleOpenCreate()}
              label="Novo Agendamento"
            />
          )}

          {canCreate && (
            <EzActionsButton
              label="Ações"
              className="h-8 px-3 text-xs rounded-lg"
              actions={[
                {
                  label: 'Novas Férias',
                  icon: <Clock className="w-3.5 h-3.5" aria-hidden="true" />,
                  onClick: () =>
                    handleOpenCreate(undefined, undefined, 'VACATION'),
                },
                {
                  label: 'Nova Ausência',
                  icon: <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />,
                  onClick: () =>
                    handleOpenCreate(undefined, undefined, 'ABSENCE'),
                },
              ]}
            />
          )}
        </div>
      </div>
    </div>
  );
}
