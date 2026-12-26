import { useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import {
  CircleDot,
  ExternalLink,
  GitPullRequest,
  Link2,
  Unlink,
} from 'lucide-react';
import { api } from '../../lib/api';
import { TechnicalDeliveries, useDeliveryList } from './TechnicalDeliveries';
import {
  EzAlert,
  EzButton,
  EzDialog,
  EzSpinner,
  EzTextInput,
  EzSegmented,
  EzTooltip,
} from '../ds';

import { TicketGithubIssue } from './TicketGithubIssue';

interface GithubLink {
  id: string;
  repository: string;
  kind: 'ISSUE' | 'PULL_REQUEST';
  number: number;
}

interface LinkList {
  canCreate?: boolean;
  canManage: boolean;
  repositories: string[];
  links: GithubLink[];
}

function reference(link: GithubLink) {
  return (
    (link.kind === 'ISSUE' ? 'Issue' : 'Pull request') + ' #' + link.number
  );
}

function githubAddress(item: GithubLink) {
  const path = item.kind === 'ISSUE' ? 'issues' : 'pull';
  return (
    'https://github.com/' + item.repository + '/' + path + '/' + item.number
  );
}

// Transmitir só a referência, nunca parâmetros da página ou âncoras de comentários.
function parseReference(input: string, allowed: string[]) {
  const match =
    /^https:\/\/github\.com\/([a-z\d-]+\/[a-z\d._-]+)\/(issues|pull)\/([1-9]\d{0,9})\/?(?:[?#][^\s]*)?$/i.exec(
      input.trim(),
    );
  if (!match || Number(match[3]) > 2147483647) return null;
  const repository = match[1].toLowerCase();
  if (!allowed.includes(repository)) return null;
  return {
    repository,
    number: Number(match[3]),
    url:
      'https://github.com/' +
      repository +
      '/' +
      match[2].toLowerCase() +
      '/' +
      match[3],
  };
}

function LinkRow({
  link,
  canManage,
  remove,
  disabled,
}: {
  link: GithubLink;
  canManage: boolean;
  remove: () => void;
  disabled: boolean;
}) {
  const Icon = link.kind === 'ISSUE' ? CircleDot : GitPullRequest;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
      <a
        href={githubAddress(link)}
        target="_blank"
        rel="noopener noreferrer"
        className="ez-focus flex min-h-11 min-w-0 items-center gap-3 rounded-control text-brand-800 hover:underline"
      >
        <Icon aria-hidden size={18} className="shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="block font-semibold">{reference(link)}</span>
          <span className="text-gray-600">{link.repository}</span>
        </span>
        <ExternalLink aria-hidden size={14} className="shrink-0" />
        <span className="sr-only">Abrir em nova aba</span>
      </a>
      {canManage && (
        <EzTooltip content="Desvincular" position="left">
          <EzButton
            title="Desvincular"
            leftIcon={Unlink}
            aria-label={
              'Desvincular ' + reference(link) + ' de ' + link.repository
            }
            onClick={remove}
            type="button"
            disabled={disabled}
            size="small"
            variant="tertiary"
            className="text-gray-600"
          />
        </EzTooltip>
      )}
    </li>
  );
}

function useGithubLinks(ticketId: string, userId: string) {
  const endpoint = '/tickets/' + ticketId + '/github-links';
  const query = useQuery<LinkList>({
    queryKey: ['tickets', ticketId, 'github-links', userId],
    queryFn: async () => (await api.get<LinkList>(endpoint)).data,
    retry: false,
    gcTime: 0,
  });
  const [address, setAddress] = useState('');
  const [removing, setRemoving] = useState<GithubLink | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);
  async function save(action: () => Promise<unknown>, message: string) {
    if (pending.current || !query.data?.canManage) return;
    pending.current = true;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await action();
      setNotice(message);
      if (!removing) setAddress('');
    } catch (reason) {
      const status = isAxiosError(reason) ? reason.response?.status : undefined;
      setError(
        status === 409
          ? 'O item já está vinculado a este chamado.'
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
    const item = parseReference(address, query.data.repositories);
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
      () => api.post(endpoint, { url: item.url }),
      'Vínculo adicionado.',
    );
  }
  return {
    query,
    address,
    setAddress,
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
  const links = useGithubLinks(ticketId, userId);
  const deliveries = useDeliveryList(ticketId, userId);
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
  const {
    query,
    address,
    setAddress,
    removing,
    setRemoving,
    busy,
    error,
    setError,
    notice,
    setNotice,
    submit,
    unlink,
  } = state;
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
  const { links, repositories, canManage, canCreate } = query.data;
  return (
    <section aria-label="Vínculos do chamado" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">
            Issues e pull requests do chamado
          </h2>
          <p className="mt-1 text-gray-600">
            Estes vínculos valem para o chamado inteiro.
          </p>
        </div>
        {canCreate && canManage && repositories.length > 0 && (
          <TicketGithubIssue
            key={JSON.stringify(repositories)}
            ticketId={ticketId}
            repositories={repositories}
            reload={() => void query.refetch()}
          />
        )}
      </div>
      {!repositories.length ? (
        <p>Nenhum repositório habilitado.</p>
      ) : canManage ? (
        <form onSubmit={submit} noValidate className="space-y-2">
          <p className="text-gray-600">
            Cole um link existente para associá-lo ao chamado. Essa ação só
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
                  'https://github.com/' + repositories[0] + '/issues/123'
                }
                disabled={busy}
                onChange={(event) => {
                  setAddress(event.target.value);
                  setError('');
                  setNotice('');
                }}
              />
            </div>
            <EzButton
              type="submit"
              label="Vincular"
              disabled={!address.trim() || busy}
              leftIcon={Link2}
              loading={busy && !removing}
            />
          </div>
          <p className="text-xs text-gray-600 [overflow-wrap:anywhere]">
            {repositories.length === 1
              ? 'Repositório permitido'
              : 'Repositórios permitidos'}{' '}
            · {repositories.join(', ')}
          </p>
        </form>
      ) : (
        <p className="text-gray-600">
          Somente atendentes vinculados à mesa podem alterar os vínculos.
        </p>
      )}
      {error && <EzAlert variant="error">{error}</EzAlert>}
      <span role="status" className="sr-only">
        {notice}
      </span>
      {links.length ? (
        <ul
          aria-label="Itens vinculados"
          className="divide-y divide-gray-200 rounded-control border border-gray-200"
        >
          {links.map((link) => (
            <LinkRow
              key={link.id}
              link={link}
              canManage={canManage}
              disabled={busy}
              remove={() => setRemoving(link)}
            />
          ))}
        </ul>
      ) : repositories.length > 0 ? (
        <p className="rounded-control border border-dashed border-gray-200 p-5 text-center text-gray-600">
          Nenhum vínculo com o GitHub neste chamado.
        </p>
      ) : null}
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
