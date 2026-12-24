import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, PenLine, Send } from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/formatDateTime';
import type { Ticket } from '../../hooks/useTickets';
import { EzAlert, EzButton, EzCheck, EzSpinner, EzTextArea } from '../ds';
import { OnSiteSignature, SignatureLines, type Ink } from './OnSiteSignature';

interface Acceptance {
  id: string;
  mode: 'REMOTE' | 'IN_PERSON';
  status: 'PENDING' | 'CONFIRMED';
  summary: string;
  createdAt: string;
  confirmedAt: string | null;
  signerName: string | null;
  requestedByName?: string;
  strokes?: Ink;
}
interface AcceptanceInfo {
  acceptance: Acceptance | null;
  requesterName: string;
  canManage: boolean;
  canRequestRemote: boolean;
}

function Receipt({ entry, portal }: { entry: Acceptance; portal: boolean }) {
  const local = entry.mode === 'IN_PERSON';
  return (
    <div className="space-y-2">
      <h3 className="flex items-center gap-2 font-semibold text-brand-800">
        <CheckCircle2 size={18} aria-hidden />
        {local ? 'Assinatura registrada' : 'Aceite confirmado'}
      </h3>
      <p className="whitespace-pre-wrap">{entry.summary}</p>
      <p className="font-medium">{entry.signerName}</p>
      <p className="text-gray-600">
        {local ? 'Presencial' : 'Portal'} ·{' '}
        {entry.confirmedAt && formatDateTime(entry.confirmedAt)} (Brasília)
      </p>
      {!portal && entry.requestedByName && (
        <p>Atendente responsável · {entry.requestedByName}</p>
      )}
      {!portal && local && entry.strokes?.length ? (
        <svg
          role="img"
          aria-label="Assinatura registrada na tela"
          viewBox="0 0 600 220"
          className="w-full max-w-sm rounded-control border border-gray-200 text-gray-900"
        >
          <SignatureLines ink={entry.strokes} />
        </svg>
      ) : null}
    </div>
  );
}

interface ActionProps {
  busy: boolean;
  save: (suffix: string, body: object) => Promise<void>;
}

function Pending({
  entry,
  portal,
  busy,
  save,
  requesterName,
  canManage,
}: {
  entry: Acceptance;
  portal: boolean;
  requesterName: string;
  canManage: boolean;
} & ActionProps) {
  const [accepted, setAccepted] = useState(false);
  return (
    <div className="space-y-3">
      <p className="font-semibold">
        {portal ? 'Confirme o atendimento' : 'Aguardando aceite'}
      </p>
      <p className="whitespace-pre-wrap rounded-control bg-gray-80 p-3">
        {entry.summary}
      </p>
      <p className="text-gray-600">
        {!portal && requesterName + ' · '}Solicitado em{' '}
        {formatDateTime(entry.createdAt)} (Brasília)
      </p>
      {portal ? (
        <>
          <EzCheck
            label="Li o resumo e confirmo o atendimento descrito."
            checked={accepted}
            disabled={busy}
            onChange={(e) => setAccepted(e.target.checked)}
          />
          <EzButton
            label="Confirmar aceite"
            disabled={!accepted}
            loading={busy}
            onClick={() =>
              void save('/' + entry.id + '/confirm', { confirmed: true })
            }
          />
        </>
      ) : (
        canManage && (
          <EzButton
            label="Cancelar solicitação"
            variant="secondary"
            className="text-brand-700"
            loading={busy}
            onClick={() => void save('/' + entry.id + '/cancel', {})}
          />
        )
      )}
    </div>
  );
}

function RequestForm({
  ticket,
  info,
  busy,
  save,
  error,
}: { ticket: Ticket; info: AcceptanceInfo; error: string } & ActionProps) {
  const [summary, setSummary] = useState('');
  const [collect, setCollect] = useState(false);
  const details = { summary: summary.trim(), requesterId: ticket.requesterId };
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">Assinatura eletrônica</h2>
        <p className="mt-1 text-gray-600">
          Opcional. O chamado pode ser encerrado sem assinatura.
        </p>
      </div>
      <EzTextArea
        label="Resumo do atendimento"
        placeholder="Descreva o serviço realizado para o cliente."
        rows={4}
        maxLength={2000}
        value={summary}
        disabled={busy}
        onChange={(event) => setSummary(event.target.value)}
      />
      <p className="text-gray-600">
        {info.canRequestRemote
          ? 'O pedido ficará disponível no portal de ' +
            info.requesterName +
            '.'
          : 'O solicitante não tem acesso ao aceite pelo portal.'}
      </p>
      <div className="flex flex-wrap gap-3">
        <EzButton
          label="Assinar na tela"
          leftIcon={PenLine}
          disabled={busy || !details.summary}
          onClick={() => setCollect(true)}
        />
        {info.canRequestRemote && (
          <EzButton
            label="Solicitar pelo portal"
            leftIcon={Send}
            variant="secondary"
            className="text-brand-700"
            loading={busy && !collect}
            disabled={!details.summary}
            onClick={() => void save('', { ...details, mode: 'REMOTE' })}
          />
        )}
      </div>
      {collect && (
        <OnSiteSignature
          protocol={ticket.protocol}
          summary={details.summary}
          busy={busy}
          error={error}
          close={() => setCollect(false)}
          submit={(signerName, strokes) =>
            void save('', {
              ...details,
              mode: 'IN_PERSON',
              signerName,
              strokes,
              confirmed: true,
            })
          }
        />
      )}
    </div>
  );
}

export function TicketAcceptance({
  ticket,
  portal,
  userId,
}: {
  ticket: Ticket;
  portal: boolean;
  userId: string;
}) {
  const url = '/tickets/' + ticket.id + '/acceptance';
  const query = useQuery<AcceptanceInfo>({
    queryKey: [
      'tickets',
      ticket.id,
      'acceptance',
      userId,
      ticket.requesterId,
      portal,
    ],
    queryFn: async () => (await api.get<AcceptanceInfo>(url)).data,
    retry: false,
    gcTime: 0,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function save(suffix: string, body: object) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await api.post(url + suffix, body);
    } catch {
      setError(
        'Não foi possível concluir a operação. Confira o estado do pedido antes de tentar novamente.',
      );
    } finally {
      await query.refetch();
      pending.current = false;
      setBusy(false);
    }
  }
  if (query.isPending) return <EzSpinner label="Consultando aceite…" />;
  if (query.isError)
    return (
      <div className="space-y-3 p-4">
        <EzAlert variant="error">Não foi possível consultar o aceite.</EzAlert>
        <EzButton
          label="Tentar novamente"
          variant="secondary"
          onClick={() => void query.refetch()}
        />
      </div>
    );
  const entry = query.data.acceptance;
  if (portal && (!entry || entry.mode !== 'REMOTE')) return null;
  return (
    <section
      aria-label="Aceite do atendimento"
      className={
        'space-y-3 text-sm text-gray-900 [overflow-wrap:anywhere] ' +
        (portal ? 'm-4 rounded-control border border-gray-200 p-4 sm:mx-6' : '')
      }
    >
      {error && <EzAlert variant="error">{error}</EzAlert>}
      {!portal && !query.data.canManage && entry?.status !== 'CONFIRMED' && (
        <p>
          Somente atendentes vinculados à mesa podem solicitar ou cancelar o
          aceite.
        </p>
      )}
      {!entry ? (
        query.data.canManage && (
          <RequestForm
            ticket={ticket}
            info={query.data}
            busy={busy}
            save={save}
            error={error}
          />
        )
      ) : entry.status === 'CONFIRMED' ? (
        <Receipt entry={entry} portal={portal} />
      ) : (
        <Pending
          key={entry.id}
          canManage={query.data.canManage}
          requesterName={query.data.requesterName}
          entry={entry}
          portal={portal}
          busy={busy}
          save={save}
        />
      )}
    </section>
  );
}
