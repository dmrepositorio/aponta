import { useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { api } from '../../lib/api';
import { EzAlert, EzButton, EzCheck, EzDialog, EzTextInput } from '../ds';
import { parseReference } from './githubReference';

export interface UncertainIssue {
  requestId: string;
  deliveryId: string;
  repository: string;
  createdAt: string;
}

function attemptTime(attempt: UncertainIssue) {
  return new Date(attempt.createdAt).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  });
}

function ReconcileDialog({
  attempt,
  ticketId,
  close,
  complete,
  reload,
}: {
  attempt: UncertainIssue;
  ticketId: string;
  close: () => void;
  complete: (message: string) => void;
  reload: () => void;
}) {
  const [address, setAddress] = useState('');
  const [absent, setAbsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const reference = parseReference(address, [attempt.repository]);
  const invalid = !!address.trim() && !reference?.isIssue;
  const ready = absent || reference?.isIssue;

  async function resolve() {
    if (!ready || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      await api.post('/tickets/' + ticketId + '/github-issues/reconcile', {
        requestId: attempt.requestId,
        confirmed: true,
        url: absent ? null : reference?.url,
      });
      complete(
        absent
          ? 'Pendência encerrada sem criação de issue.'
          : 'Issue vinculada à entrega.',
      );
    } catch (reason) {
      const status = isAxiosError(reason) ? reason.response?.status : undefined;
      setError(
        status === 409
          ? 'Confira se a pendência ainda está aberta e se a issue pertence à entrega.'
          : 'Não foi possível resolver a pendência. Confira a lista antes de tentar novamente.',
      );
      sending.current = false;
      setBusy(false);
    } finally {
      reload();
    }
  }
  return (
    <EzDialog
      open
      title="Resolver pendência"
      message="Confira o resultado no GitHub antes de confirmar. Esta ação não publica uma nova issue."
      confirmLabel="Confirmar resolução"
      confirmDisabled={!ready}
      confirmLoading={busy}
      lockWhileLoading
      onConfirm={() => void resolve()}
      onCancel={close}
    >
      <div className="mt-4 space-y-4">
        <div className="[overflow-wrap:anywhere]">
          <p className="font-semibold">{attempt.repository}</p>
          <time dateTime={attempt.createdAt}>{attemptTime(attempt)}</time>
        </div>
        <EzTextInput
          label="URL da issue encontrada"
          type="url"
          autoComplete="off"
          spellCheck={false}
          maxLength={2048}
          value={address}
          disabled={absent || busy}
          hasError={invalid}
          message={
            invalid ? 'Cole o link de uma issue deste repositório.' : undefined
          }
          onChange={(event) => {
            setAddress(event.target.value);
            setError('');
          }}
        />
        <EzCheck
          label="Conferi no GitHub e a issue não foi criada."
          checked={absent}
          disabled={busy || !!address.trim()}
          onChange={(event) => {
            setAbsent(event.target.checked);
            setError('');
          }}
        />
        {error && <EzAlert variant="error">{error}</EzAlert>}
      </div>
    </EzDialog>
  );
}

export function IssueReconciliation({
  ticketId,
  attempts = [],
  canManage,
  disabled,
  reload,
}: {
  ticketId: string;
  attempts?: UncertainIssue[];
  canManage: boolean;
  disabled: boolean;
  reload: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  if (!canManage) return null;
  const current = attempts.find((row) => row.requestId === selected);
  return (
    <>
      {notice && (
        <EzAlert variant="success" onClose={() => setNotice('')}>
          {notice}
        </EzAlert>
      )}
      {attempts.length > 0 && (
        <ul
          aria-label="Publicações a conferir"
          className="divide-y divide-gray-200 rounded-control border border-gray-200"
        >
          {attempts.map((attempt) => (
            <li
              key={attempt.requestId}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-3"
            >
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <p className="font-semibold">Publicação não confirmada</p>
                <p>{attempt.repository}</p>
                <time
                  className="text-xs text-gray-600"
                  dateTime={attempt.createdAt}
                >
                  {attemptTime(attempt)}
                </time>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <a
                  className="ez-focus inline-flex min-h-11 items-center text-brand-800 underline"
                  href={'https://github.com/' + attempt.repository + '/issues'}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Conferir no GitHub
                </a>
                <EzButton
                  label="Resolver pendência"
                  disabled={disabled}
                  size="small"
                  variant="secondary"
                  onClick={() => {
                    setNotice('');
                    setSelected(attempt.requestId);
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {current && (
        <ReconcileDialog
          key={current.requestId}
          ticketId={ticketId}
          attempt={current}
          reload={reload}
          close={() => setSelected(null)}
          complete={(message) => {
            setSelected(null);
            setNotice(message);
          }}
        />
      )}
    </>
  );
}
