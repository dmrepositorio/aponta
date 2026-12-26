import { issueConflictMessage } from './GithubIssueDestination';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { isAxiosError } from 'axios';
import { RepositoryCreation, type CreationOption } from './RepositoryCreation';
import { api } from '../../lib/api';
import { EzButton, EzSearchSelect, EzSpinner } from '../ds';

export interface SavedDestination {
  owner: string;
  repository: string;
}
interface Resolution extends CreationOption {
  owner: string;
  repositories: string[];
  repository: string | null;
  stale?: boolean;
}
type Choice = { repository?: string };
interface Props {
  path: string;
  userId: string;
  suggested: string;
  saved?: SavedDestination | null;
  onResolved: () => void;
  onLinked: () => void;
}

function GithubLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="ez-focus inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-control text-brand-800 underline underline-offset-2"
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className="min-w-0 [overflow-wrap:anywhere]">{children}</span>
      <ExternalLink size={14} className="shrink-0" aria-hidden />
    </a>
  );
}

function Saved({
  destination,
  edit,
}: {
  destination: SavedDestination;
  edit: () => void;
}) {
  const { owner, repository } = destination;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="min-w-0 max-w-full">
        <p className="text-xs text-gray-600">Repositório</p>
        <GithubLink href={'https://github.com/' + owner + '/' + repository}>
          {owner}/{repository}
        </GithubLink>
      </div>
      <EzButton
        label="Alterar repositório"
        size="small"
        className="text-brand-800"
        variant="secondary"
        onClick={edit}
      />
    </div>
  );
}

function MissingRepository({
  owner,
  suggested,
  reload,
}: {
  owner: string;
  suggested: string;
  reload: () => void;
}) {
  const url =
    'https://github.com/new?' +
    new URLSearchParams({ owner, name: suggested, visibility: 'private' });
  return (
    <div className="space-y-1 text-gray-700">
      <p>
        Nenhum repositório compatível visível. Confira o acesso do App antes de
        criar um novo.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GithubLink href={url}>Criar repositório no GitHub</GithubLink>
        <EzButton
          variant="secondary"
          className="text-brand-800"
          label="Consultar novamente"
          size="small"
          leftIcon={RefreshCw}
          onClick={reload}
        />
      </div>
    </div>
  );
}

function creationOption(result: Resolution): CreationOption | null {
  if (result.stale) return {};
  if (!result.creation) return null;
  return { creation: result.creation, confirmationId: result.confirmationId };
}

function selectedRepository(result?: Resolution): SavedDestination | null {
  if (!result?.repository || result.stale) return null;
  return { owner: result.owner, repository: result.repository };
}

export function TechnicalDestination({
  path,
  userId,
  suggested,
  saved,
  onResolved,
  onLinked,
}: Props) {
  const [created, setCreated] = useState<SavedDestination | null>(null);
  const [choice, setChoice] = useState<Choice>({});
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  // A consulta pode salvar o único repositório no Aponta. Não a repita por foco ou reconexão.
  const query = useQuery({
    queryKey: ['technical-destination', userId, path, choice, version],
    queryFn: async () => {
      const result = (await api.post<Resolution>(path, choice)).data;
      if (selectedRepository(result)) onResolved();
      return result;
    },
    enabled: !saved || version > 0,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  function resolve(next: Choice, edit = false) {
    setCreated(null);
    setEditing(edit);
    setChoice(next);
    setVersion((v) => v + 1);
  }
  const result = query.data;
  const current =
    created ?? (version === 0 && saved ? saved : selectedRepository(result));
  if (current && !editing)
    return <Saved destination={current} edit={() => resolve({}, true)} />;
  if (query.isError) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-gray-800">
          {destinationFailure(query.error)}
        </p>
        <EzButton
          variant="secondary"
          className="text-brand-800"
          size="small"
          label="Tentar novamente"
          onClick={() => resolve({}, editing)}
        />
      </div>
    );
  }
  if (!result) return <EzSpinner label="Consultando repositórios no GitHub…" />;
  const option = creationOption(result);
  return (
    <div className="space-y-2">
      {!result.repositories.length && (
        <p className="text-sm text-gray-600 [overflow-wrap:anywhere]">
          Nome sugerido ·{' '}
          <code className="inline-block max-w-full">{suggested}</code>
        </p>
      )}
      {result.stale && (
        <p role="status">O repositório salvo não está mais disponível.</p>
      )}
      {result.repositories.length ? (
        <div className="max-w-lg">
          <EzSearchSelect
            label="Repositório"
            placeholder="Buscar repositório"
            options={result.repositories.map((name) => ({
              value: name,
              label: name,
            }))}
            value={current?.repository ?? ''}
            onChange={(repository) => resolve({ repository })}
          />
        </div>
      ) : option ? (
        <RepositoryCreation
          path={path}
          owner={result.owner}
          suggested={suggested}
          {...option}
          refresh={onLinked}
          reload={() => resolve({})}
          onLinked={(destination) => {
            setCreated(destination);
            setEditing(false);
            onLinked();
          }}
        />
      ) : (
        <MissingRepository
          owner={result.owner}
          suggested={suggested}
          reload={() => resolve({})}
        />
      )}
      {editing && current && (
        <EzButton
          variant="tertiary"
          className="text-brand-800"
          size="small"
          label="Manter repositório"
          onClick={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function destinationFailure(error: unknown) {
  const conflict = isAxiosError(error) && error.response?.status === 409;
  return conflict
    ? (issueConflictMessage(error) ??
        'Confira o acrônimo e o tipo desta entrega antes de consultar novamente.')
    : 'Não foi possível consultar os repositórios. Confira o acesso do GitHub App.';
}
