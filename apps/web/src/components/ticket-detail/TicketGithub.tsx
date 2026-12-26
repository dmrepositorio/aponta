import { useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Link2 } from 'lucide-react';
import { type GithubLink, LinkRow, reference } from './GithubLinkRow';
import { api } from '../../lib/api';
import { TechnicalDeliveries, useDeliveryList } from './TechnicalDeliveries';
import {
  EzAlert,
  EzButton,
  EzDialog,
  EzSpinner,
  EzTextInput,
  EzSegmented,
} from '../ds';

import { TicketGithubIssue } from './TicketGithubIssue';

import {
  DeliveryChoice,
  distinguishDeliveries,
  issueUrl,
  PendingIssues,
  type IssueDestination,
  type PendingIssue,
} from './GithubIssueDestination';

import { parseReference } from './githubReference';
import {
  IssueReconciliation,
  type UncertainIssue,
} from './IssueReconciliation';

interface LinkList {
  uncertainIssues?: UncertainIssue[];
  requiresDelivery?: boolean;
  issueDestinations?: IssueDestination[];
  pendingIssues?: PendingIssue[];
  canCreate?: boolean;
  canManage: boolean;
  repositories: string[];
  links: GithubLink[];
}

function useGithubLinks(
  ticketId: string,
  userId: string,
  deliveries: ReturnType<typeof useDeliveryList>,
) {
  const endpoint = '/tickets/' + ticketId + '/github-links';
  const query = useQuery({
    queryKey: ['tickets', ticketId, 'github-links', userId],
    queryFn: async () => (await api.get<LinkList>(endpoint)).data,
    select: (listing) => ({
      ...listing,
      issueDestinations: distinguishDeliveries(
        listing.issueDestinations ?? [],
        deliveries.data?.deliveries ?? [],
      ),
    }),
    retry: false,
    gcTime: 0,
  });
  const [address, setAddress] = useState('');
  const [choice, choose] = useState('');
  const item = parseReference(
    address,
    query.data?.repositories ?? [],
    query.data?.requiresDelivery ? query.data.issueDestinations : undefined,
  );
  const technical = !!(item?.isIssue && query.data?.requiresDelivery);
  const choices = technical
    ? (query.data?.issueDestinations ?? []).filter(
        (destination) => destination.repository === item?.repository,
      )
    : [];
  const delivery =
    choices.length === 1
      ? choices[0]
      : choices.find((option) => option.deliveryId === choice);
  const [removing, setRemoving] = useState<GithubLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  async function save(
    action: () => Promise<unknown>,
    message: string,
    clearUrl = false,
  ) {
    if (pending.current || !query.data?.canManage) return;
    pending.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await action();
      setNotice(message);
      if (clearUrl) setAddress('');
    } catch (reason) {
      const status = isAxiosError(reason) ? reason.response?.status : undefined;
      setError(
        status === 409
          ? 'Confira os vínculos e o repositório atual da entrega.'
          : status === 403
            ? 'Você não tem permissão para alterar os vínculos.'
            : 'Não foi possível atualizar os vínculos. Confira a lista e tente novamente.',
      );
    } finally {
      setRemoving(null);
      await query.refetch();
      setBusy(false);
      pending.current = false;
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!query.data?.canManage) return;
    setNotice('');
    if (technical && !delivery) return;
    if (!item) {
      setError(
        'Informe a URL de uma issue ou pull request de um repositório permitido.',
      );
      return;
    }
    if (
      query.data.links.some(
        (link) =>
          link.repository === item.repository && link.number === item.number,
      )
    ) {
      setError('O item já está vinculado a este chamado.');
      return;
    }
    void save(
      () =>
        api.post(endpoint, {
          url: item.url,
          ...(delivery && { deliveryId: delivery.deliveryId }),
        }),
      'Vínculo adicionado.',
      true,
    );
  }
  return {
    query,
    address,
    setAddress: (url: string) => {
      setAddress(url);
      choose('');
    },
    choices,
    delivery,
    technical,
    choose,
    resume: (issue: PendingIssue) =>
      save(
        () =>
          api.post(endpoint, {
            url: issueUrl(issue),
            deliveryId: issue.deliveryId,
          }),
        'Issue vinculada.',
      ),
    removing,
    setRemoving,
    busy,
    error,
    setError,
    notice,
    setNotice,
    submit,
    unlink: (id: string) =>
      save(() => api.delete(endpoint + '/' + id), 'Vínculo removido.'),
  };
}

export function TicketGithub({
  ticketId,
  userId,
}: {
  ticketId: string;
  userId: string;
}) {
  const deliveries = useDeliveryList(ticketId, userId);
  const links = useGithubLinks(ticketId, userId, deliveries);
  const [view, setView] = useState<'deliveries' | 'links'>('deliveries');
  const count = deliveries.data?.deliveries?.length;
  const total = links.query.data?.links.length;
  return (
    <section
      data-testid="tab-panel-github"
      aria-label="GitHub do chamado"
      className="space-y-4 text-sm text-gray-900"
    >
      <EzSegmented
        aria-label="Visualização do GitHub"
        size="toolbar"
        className="max-w-full max-sm:w-full [&_button]:flex-1 [&_button]:px-2 sm:[&_button]:flex-auto sm:[&_button]:px-4 [&_button[aria-pressed=true]]:text-brand-800 [&_button[aria-pressed=false]]:text-gray-700"
        options={[
          {
            value: 'deliveries',
            label:
              count === undefined ? 'Entregas' : 'Entregas (' + count + ')',
          },
          {
            value: 'links',
            label:
              total === undefined
                ? 'Issues e PRs'
                : 'Issues e PRs (' + total + ')',
          },
        ]}
        value={view}
        onChange={setView}
      />
      {/* Manter os seletores montados evita repetir a resolução ao voltar. */}
      <div hidden={view !== 'deliveries'}>
        <TechnicalDeliveries
          ticketId={ticketId}
          userId={userId}
          query={deliveries}
        />
      </div>
      {view === 'links' && <LinkedItems ticketId={ticketId} state={links} />}
    </section>
  );
}

function LinkedItems({
  ticketId,
  state,
}: {
  ticketId: string;
  state: ReturnType<typeof useGithubLinks>;
}) {
  const { query, resume, removing, setRemoving, busy, error, notice, unlink } =
    state;
  if (query.isPending) return <EzSpinner label="Consultando vínculos…" />;
  if (query.isError)
    return (
      <div className="space-y-3">
        <EzAlert variant="error">
          Não foi possível consultar os vínculos.
        </EzAlert>
        <EzButton
          variant="secondary"
          label="Tentar novamente"
          onClick={() => void query.refetch()}
        />
      </div>
    );
  const {
    repositories,
    canManage,
    canCreate,
    requiresDelivery,
    issueDestinations,
    pendingIssues = [],
  } = query.data;
  const destinations = requiresDelivery ? issueDestinations : undefined;
  const hasIssues = destinations
    ? destinations.length > 0
    : repositories.length > 0;
  const noDestination = requiresDelivery && issueDestinations.length === 0;
  return (
    <section aria-label="Vínculos do chamado" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">
            Issues e pull requests do chamado
          </h2>
          <p className="mt-1 text-gray-600">
            {requiresDelivery
              ? 'Cada nova issue precisa de uma entrega técnica.'
              : 'Estes vínculos valem para o chamado inteiro.'}
          </p>
        </div>
        {canCreate && canManage && hasIssues && (
          <TicketGithubIssue
            key={JSON.stringify([
              repositories,
              destinations,
              pendingIssues,
              query.data.uncertainIssues,
            ])}
            destinations={destinations}
            ticketId={ticketId}
            repositories={repositories}
            reload={() => void query.refetch()}
          />
        )}
      </div>
      <IssueReconciliation
        canManage={canManage}
        ticketId={ticketId}
        attempts={query.data.uncertainIssues}
        disabled={busy}
        reload={() => void query.refetch()}
      />
      {canManage && pendingIssues.length > 0 && (
        <PendingIssues issues={pendingIssues} busy={busy} resume={resume} />
      )}
      {canManage && noDestination && (
        <EzAlert variant="warning">
          Em Entregas, confira o repositório vinculado e o acesso do GitHub App.
          Para destinos públicos, confira a lista de repositórios permitidos com
          o administrador.
        </EzAlert>
      )}
      {!repositories.length && !hasIssues ? (
        <p>Nenhum repositório habilitado.</p>
      ) : canManage ? (
        <ManualLinkForm
          state={state}
          listing={query.data}
          noDestination={noDestination}
        />
      ) : (
        <p className="text-gray-600">
          Somente atendentes vinculados à mesa podem alterar os vínculos.
        </p>
      )}
      {error && <EzAlert variant="error">{error}</EzAlert>}
      <span role="status" className="sr-only">
        {notice}
      </span>
      <LinkedList listing={query.data} busy={busy} setRemoving={setRemoving} />
      {removing && canManage && (
        <EzDialog
          open
          title="Desvincular do chamado?"
          message={
            reference(removing) +
            ' de ' +
            removing.repository +
            ' continuará no GitHub. Apenas o vínculo com este chamado será removido.'
          }
          confirmLabel="Desvincular"
          variant="danger"
          confirmLoading={busy}
          lockWhileLoading
          onCancel={() => setRemoving(null)}
          onConfirm={() => void unlink(removing.id)}
        />
      )}
    </section>
  );
}

function ManualLinkForm({
  state,
  listing,
  noDestination,
}: {
  state: ReturnType<typeof useGithubLinks>;
  listing: LinkList;
  noDestination?: boolean;
}) {
  const { repositories, requiresDelivery } = listing;
  const {
    address,
    setAddress,
    choices,
    delivery,
    technical,
    choose,
    setError,
    setNotice,
    submit,
    busy,
    removing,
  } = state;
  return (
    <form onSubmit={submit} noValidate className="space-y-2">
      <p className="text-gray-600">
        Para vincular um item existente, cole o link do GitHub. Essa ação só
        altera o Aponta.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[1_1_20rem]">
          <EzTextInput
            label="URL da issue ou pull request"
            type="url"
            autoComplete="off"
            spellCheck={false}
            maxLength={2048}
            value={address}
            placeholder={
              requiresDelivery
                ? 'Cole o link do GitHub'
                : 'https://github.com/' + repositories[0] + '/issues/123'
            }
            disabled={busy}
            onChange={(event) => {
              setAddress(event.target.value);
              setError('');
              setNotice('');
            }}
          />
        </div>
        {choices.length > 1 && (
          <div className="min-w-0 flex-[1_1_16rem]">
            <DeliveryChoice
              choices={choices}
              value={delivery?.deliveryId ?? ''}
              disabled={busy}
              choose={(option) => choose(option.deliveryId)}
            />
          </div>
        )}
        <EzButton
          type="submit"
          label="Vincular"
          disabled={!address.trim() || busy || (technical && !delivery)}
          leftIcon={Link2}
          loading={busy && !removing}
        />
      </div>
      {technical && !noDestination && !choices.length && (
        <EzAlert variant="warning">
          Este repositório não corresponde a uma entrega. Confira o destino em
          Entregas.
        </EzAlert>
      )}
      {choices.length === 1 && (
        <p role="status" className="text-sm text-gray-700">
          Entrega técnica · {choices[0].typeName}
        </p>
      )}
      {requiresDelivery && !!listing.issueDestinations?.length && (
        <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">
          Issues das entregas ·{' '}
          {[
            ...new Set(
              listing.issueDestinations.map((option) => option.repository),
            ),
          ].join(', ')}
        </p>
      )}
      {repositories.length > 0 && (
        <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">
          {requiresDelivery
            ? 'Pull requests'
            : repositories.length === 1
              ? 'Repositório permitido'
              : 'Repositórios permitidos'}{' '}
          · {repositories.join(', ')}
        </p>
      )}
    </form>
  );
}

function LinkedList({
  listing,
  busy,
  setRemoving,
}: {
  listing: LinkList;
  busy: boolean;
  setRemoving: (link: GithubLink) => void;
}) {
  const {
    links,
    repositories,
    canManage,
    issueDestinations = [],
    pendingIssues = [],
  } = listing;
  return links.length ? (
    <ul
      aria-label="Itens vinculados"
      className="divide-y divide-gray-200 rounded-control border border-gray-200"
    >
      {links.map((link) => (
        <LinkRow
          key={link.id}
          link={link}
          typeName={
            issueDestinations.find(
              (option) => option.deliveryId === link.deliveryId,
            )?.typeName
          }
          canManage={canManage}
          disabled={busy}
          remove={() => setRemoving(link)}
        />
      ))}
    </ul>
  ) : (repositories.length > 0 || issueDestinations.length > 0) &&
    !pendingIssues.length &&
    !listing.uncertainIssues?.length ? (
    <p className="rounded-control border border-dashed border-gray-200 p-5 text-center text-gray-600">
      Nenhum vínculo com o GitHub neste chamado.
    </p>
  ) : null;
}
