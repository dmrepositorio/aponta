import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useState } from 'react';
import { Pause, Play, PlayCircle, Square, X } from 'lucide-react';
import {
  TimerContractSelection,
  type ActivityTimer,
} from '../../hooks/useActivityTimer';
import type { Contract } from '../../hooks/useContracts';
import { EzButton, EzDialog, EzSelect } from '../ds';
import { formatTimerSeconds } from '../tickets/ticketWorklogsFormat';

interface HeaderTimerProps {
  timer: ActivityTimer;
  onTimerError: (message: string) => void;
  onChooseContract: () => void;
}

type TimerAction = 'iniciar' | 'pausar' | 'retomar' | 'parar' | 'cancelar';

export function TicketHeaderTimer({
  timer,
  onTimerError,
  onChooseContract,
}: HeaderTimerProps) {
  const mobile = useMediaQuery('(max-width: 639px)');
  const [action, setAction] = useState<TimerAction | null>(null);
  const [discardId, setDiscardId] = useState<string>();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [contractId, setContractId] = useState('');

  async function perform(next: TimerAction, run: () => void | Promise<void>) {
    if (action) return;
    setAction(next);
    onTimerError('');
    try {
      await run();
      setContracts([]);
      setContractId('');
    } catch (error) {
      if (error instanceof TimerContractSelection) {
        setContracts(error.contracts);
        setContractId('');
      } else if (next === 'iniciar') {
        onTimerError(
          error instanceof Error
            ? error.message
            : 'Não foi possível iniciar o cronômetro.',
        );
        onChooseContract();
      } else {
        onTimerError(`Não foi possível ${next} o cronômetro. Tente novamente.`);
      }
    } finally {
      setAction(null);
      setDiscardId(undefined);
    }
  }

  const paused = timer.timerPaused;
  return (
    <div
      data-testid="ticket-header-timer"
      className="flex w-full max-w-full flex-wrap items-center gap-2 sm:w-auto"
    >
      {timer.timerActive ? (
        <>
          <span
            className="font-mono text-sm font-semibold text-gray-800"
            data-testid="ticket-header-timer-display"
          >
            {formatTimerSeconds(timer.timerSeconds)}
          </span>
          <EzButton
            type="button"
            variant="secondary"
            size="small"
            leftIcon={paused ? Play : Pause}
            label={paused ? 'Retomar' : 'Pausar'}
            aria-label={paused ? 'Retomar cronômetro' : 'Pausar cronômetro'}
            disabled={!!action}
            onClick={() =>
              paused
                ? perform('retomar', timer.handleResumeTimer)
                : perform('pausar', timer.handlePauseTimer)
            }
          />
          <EzButton
            type="button"
            variant="danger"
            size="small"
            leftIcon={Square}
            label="Parar"
            aria-label="Parar pré-apontamento"
            title="Parar pré-apontamento"
            data-testid="ticket-header-stop-btn"
            onClick={() => perform('parar', timer.handleStopTimer)}
            disabled={!!action}
            loading={action === 'parar'}
          />
          <EzButton
            type="button"
            variant="tertiary"
            size="small"
            leftIcon={X}
            aria-label="Cancelar cronômetro"
            title="Cancelar cronômetro"
            disabled={!!action}
            onClick={() => setDiscardId(timer.running?.id)}
          />
          <EzDialog
            open={!!discardId && discardId === timer.running?.id}
            variant="danger"
            title="Cancelar cronômetro?"
            message="O tempo deste pré-apontamento será descartado."
            confirmLabel="Descartar"
            cancelLabel="Voltar"
            confirmLoading={action === 'cancelar'}
            lockWhileLoading
            onCancel={() => setDiscardId(undefined)}
            onConfirm={() =>
              perform('cancelar', () => timer.handleCancelTimer(discardId))
            }
          />
        </>
      ) : (
        <>
          {contracts.length > 0 && (
            <EzSelect
              id="header-timer-contract"
              label="Contrato para iniciar"
              variant="compact"
              className="min-w-0 max-w-full sm:w-64"
              value={contractId}
              onChange={(event) => setContractId(event.target.value)}
            >
              <option value="">Selecione um contrato</option>
              {contracts.map((contract) => (
                <option key={contract.id} value={contract.id}>
                  {contract.name || contract.organization?.name || contract.id}
                </option>
              ))}
            </EzSelect>
          )}
          <EzButton
            type="button"
            size={mobile ? 'small' : 'medium'}
            aria-label="Iniciar apontamento"
            className="max-sm:px-3"
            leftIcon={PlayCircle}
            label={mobile ? 'Iniciar' : 'Iniciar apontamento'}
            title="Inicia um pré-apontamento: o horário de início fica salvo e o fim é preenchido ao parar"
            data-testid="ticket-header-play-btn"
            onClick={() =>
              perform('iniciar', () =>
                timer.handleStartTimer(contractId || undefined),
              )
            }
            disabled={contracts.length > 0 && !contractId}
            loading={action === 'iniciar'}
          />
        </>
      )}
    </div>
  );
}
