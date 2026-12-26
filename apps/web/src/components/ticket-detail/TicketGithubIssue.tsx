import { useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { CirclePlus } from 'lucide-react';
import { api } from '../../lib/api';
import {
  EzAlert,
  EzButton,
  EzCheck,
  EzModal,
  EzSelect,
  EzTextArea,
  EzTextInput,
} from '../ds';

import {
  DeliveryChoice,
  type IssueDestination,
} from './GithubIssueDestination';

interface Draft {
  deliveryId?: string;
  repository: string;
  title: string;
  body: string;
}
interface Publication {
  number: number;
  linked: boolean;
}
interface IssueProps {
  ticketId: string;
  repositories: string[];
  destinations?: IssueDestination[];
  reload: () => void;
}

function IssueEditor({
  draft,
  change,
  repositories,
  destinations,
}: {
  draft: Draft;
  change: (draft: Draft) => void;
  repositories: string[];
  destinations?: IssueDestination[];
}) {
  return (
    <>
      {destinations && destinations.length > 1 ? (
        <DeliveryChoice
          choices={destinations}
          value={draft.deliveryId ?? ''}
          choose={({ deliveryId, repository }) =>
            change({ ...draft, deliveryId, repository })
          }
        />
      ) : !destinations && repositories.length > 1 ? (
        <EzSelect
          label="Repositório"
          value={draft.repository}
          onChange={(e) => change({ ...draft, repository: e.target.value })}
        >
          {repositories.map((repo) => (
            <option key={repo} value={repo}>
              {repo}
            </option>
          ))}
        </EzSelect>
      ) : (
        <Destination
          repository={draft.repository}
          typeName={destinations?.[0].typeName}
        />
      )}
      <EzTextInput
        required
        autoFocus
        label="Título da issue"
        maxLength={256}
        autoComplete="off"
        value={draft.title}
        onChange={(e) => change({ ...draft, title: e.target.value })}
      />
      <EzTextArea
        required
        label="Descrição da issue"
        maxLength={10000}
        rows={6}
        value={draft.body}
        onChange={(e) => change({ ...draft, body: e.target.value })}
        message="Use apenas informações que possam ser compartilhadas no GitHub."
      />
    </>
  );
}
function Destination({
  repository,
  typeName,
}: {
  repository: string;
  typeName?: string;
}) {
  return (
    <div>
      {typeName && (
        <div className="mb-2">
          <span className="text-xs text-gray-600">Entrega técnica</span>
          <p className="font-semibold text-gray-900">{typeName}</p>
        </div>
      )}
      <span className="text-xs text-gray-600">Repositório</span>
      <p className="font-semibold text-gray-900">{repository}</p>
    </div>
  );
}
function failureMessage(reason: unknown) {
  const response = isAxiosError(reason) ? reason.response : undefined;
  switch (response?.status) {
    case 400:
      return 'Confira o repositório, o título e a descrição.';
    case 403:
    case 404:
      return 'A publicação não está disponível para este chamado.';
    case 502:
      return response.data?.message === 'O GitHub recusou a publicação.'
        ? 'O GitHub recusou a criação. Confira os dados e as permissões do App.'
        : null;
    case 503:
      return response.data?.message === 'Integração com GitHub indisponível.'
        ? 'Integração indisponível. Nenhum texto foi enviado ao GitHub.'
        : null;
    default:
      return null;
  }
}

function IssueForm({
  ticketId,
  repositories,
  destinations,
  close,
  finish,
}: {
  ticketId: string;
  repositories: string[];
  destinations?: IssueDestination[];
  close: () => void;
  finish: (repo: string, result: Publication | null) => void;
}) {
  const [draft, setDraft] = useState<Draft>({
    repository: destinations
      ? destinations.length === 1
        ? destinations[0].repository
        : ''
      : repositories[0],
    ...(destinations?.length === 1 && {
      deliveryId: destinations[0].deliveryId,
    }),
    title: '',
    body: '',
  });
  const [review, setReview] = useState<Draft | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  function edit() {
    setConfirmed(false);
    setReview(null);
  }
  function preview() {
    setError('');
    setReview({ ...draft, title: draft.title.trim(), body: draft.body.trim() });
  }
  async function publish() {
    if (
      !review ||
      !confirmed ||
      sending.current ||
      !(destinations
        ? destinations.some(
            (option) =>
              option.deliveryId === review.deliveryId &&
              option.repository === review.repository,
          )
        : repositories.includes(review.repository))
    )
      return;
    sending.current = true;
    setBusy(true);
    try {
      const response = await api.post<Publication>(
        '/tickets/' + ticketId + '/github-issues',
        { ...review, confirmed: true, requestId: crypto.randomUUID() },
      );
      const result = response.data;
      finish(
        review.repository,
        Number.isSafeInteger(result?.number) && result.number > 0
          ? result
          : null,
      );
    } catch (reason) {
      const message = failureMessage(reason);
      if (!message) {
        finish(review.repository, null);
        return;
      }
      setError(message);
      edit();
      sending.current = false;
      setBusy(false);
    }
  }
  return (
    <EzModal
      isOpen
      title={review ? 'Revisar issue' : 'Criar issue'}
      maxWidth="xl"
      preventOutsideClose
      onClose={() => {
        if (!sending.current) close();
      }}
      className="max-h-dvh sm:max-h-[90dvh]"
      footer={
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <EzButton
            type="button"
            variant="secondary"
            className="text-brand-800"
            label="Cancelar"
            disabled={busy}
            onClick={close}
          />
          {review ? (
            <>
              <EzButton
                type="button"
                variant="secondary"
                className="text-brand-800"
                label="Editar"
                disabled={busy}
                onClick={edit}
              />
              <EzButton
                type="button"
                label="Publicar no GitHub"
                loading={busy}
                disabled={!confirmed || busy}
                onClick={() => void publish()}
              />
            </>
          ) : (
            <EzButton
              type="button"
              label="Revisar"
              disabled={
                !draft.repository || !draft.title.trim() || !draft.body.trim()
              }
              onClick={preview}
            />
          )}
        </div>
      }
    >
      <div
        className="space-y-4 [overflow-wrap:anywhere]"
        key={review ? 'review' : 'edit'}
      >
        {error && <EzAlert variant="error">{error}</EzAlert>}
        {review ? (
          <IssueReview
            review={review}
            destinations={destinations}
            busy={busy}
            confirmed={confirmed}
            setConfirmed={setConfirmed}
          />
        ) : (
          <IssueEditor
            draft={draft}
            change={setDraft}
            repositories={repositories}
            destinations={destinations}
          />
        )}
      </div>
    </EzModal>
  );
}

export function TicketGithubIssue({
  ticketId,
  repositories,
  destinations,
  reload,
}: IssueProps) {
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<{
    repo: string;
    result: Publication | null;
  } | null>(null);
  function finish(repo: string, result: Publication | null) {
    setOpen(false);
    setOutcome({ repo, result });
    reload();
  }
  return (
    <>
      <EzButton
        type="button"
        label="Criar issue"
        leftIcon={CirclePlus}
        variant="secondary"
        className="text-brand-800"
        onClick={() => {
          setOutcome(null);
          setOpen(true);
        }}
      />
      {open && (
        <IssueForm
          ticketId={ticketId}
          repositories={repositories}
          destinations={destinations}
          close={() => setOpen(false)}
          finish={finish}
        />
      )}
      {outcome && (
        <div className="w-full [overflow-wrap:anywhere]">
          {!outcome.result ? (
            <EzAlert variant="warning">
              Não foi possível confirmar a publicação. Confira o GitHub em{' '}
              {outcome.repo} antes de tentar novamente.
            </EzAlert>
          ) : outcome.result.linked ? (
            <EzAlert variant="success">
              Issue #{outcome.result.number} criada e vinculada.
            </EzAlert>
          ) : (
            <EzAlert variant="warning">
              <a
                className="underline"
                target="_blank"
                rel="noopener noreferrer"
                href={
                  'https://github.com/' +
                  outcome.repo +
                  '/issues/' +
                  outcome.result.number
                }
              >
                Issue #{outcome.result.number}
              </a>{' '}
              criada. Copie o endereço e vincule manualmente abaixo.
            </EzAlert>
          )}
        </div>
      )}
    </>
  );
}

function IssueReview({
  review,
  destinations,
  busy,
  confirmed,
  setConfirmed,
}: {
  review: Draft;
  destinations?: IssueDestination[];
  busy: boolean;
  confirmed: boolean;
  setConfirmed: (value: boolean) => void;
}) {
  return (
    <>
      <Destination
        repository={review.repository}
        typeName={
          destinations?.find(
            (destination) => destination.deliveryId === review.deliveryId,
          )?.typeName
        }
      />
      <div className="space-y-2 border-y border-gray-200 py-4">
        <h3 className="whitespace-pre-wrap text-base font-semibold text-gray-900">
          {review.title}
        </h3>
        <p className="whitespace-pre-wrap font-normal text-gray-800">
          {review.body}
        </p>
      </div>
      <p>
        O repositório pode ser público. Confira se o texto está livre de dados
        de clientes, senhas e links internos.
      </p>
      <EzCheck
        autoFocus
        disabled={busy}
        label="Revisei o conteúdo e autorizo a publicação."
        checked={confirmed}
        onChange={(e) => setConfirmed(e.target.checked)}
      />
    </>
  );
}
