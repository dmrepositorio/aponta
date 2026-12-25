import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { isAxiosError } from 'axios';
import { api } from '../../lib/api';
import { EzButton, EzSearchSelect, EzSpinner } from '../ds';

export interface SavedDestination {
  owner: string;
  repository: string;
  projectNumber: number;
  projectTitle: string;
}
interface Resolution {
  owner: string;
  repositories: string[];
  repository: string | null;
  projects: { number: number; title: string }[];
  projectNumber: number | null;
  stale?: boolean;
}
type Choice = { repository?: string; projectNumber?: number };
interface Props {
  path: string;
  userId: string;
  suggested: string;
  saved?: SavedDestination | null;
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
  const { owner, repository, projectTitle, projectNumber } = destination;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <div className="grid min-w-0 flex-[1_1_25rem] gap-x-6 gap-y-1 sm:grid-cols-2">
        <div className="min-w-0">
          <p className="text-xs text-gray-600">Repositório</p>
          <GithubLink href={'https://github.com/' + owner + '/' + repository}>
            {owner}/{repository}
          </GithubLink>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-gray-600">Projeto</p>
          <GithubLink
            href={
              'https://github.com/orgs/' + owner + '/projects/' + projectNumber
            }
          >
            {projectTitle} · #{projectNumber}
          </GithubLink>
        </div>
      </div>
      <EzButton
        label="Alterar destino"
        size="small"
        className="text-brand-800"
        variant="secondary"
        onClick={edit}
      />
    </div>
  );
}

function MissingResource({
  owner,
  repository,
  suggested,
  reload,
}: {
  owner: string;
  repository: string | null;
  suggested: string;
  reload: () => void;
}) {
  const url = repository
    ? 'https://github.com/' + owner + '/' + repository + '/projects'
    : 'https://github.com/new?' +
      new URLSearchParams({ owner, name: suggested, visibility: 'private' });
  return (
    <div className="space-y-1 text-gray-700">
      <p>
        {repository
          ? 'Nenhum projeto ativo visível. Associe um projeto ao repositório no GitHub ou confira as permissões do App.'
          : 'Nenhum repositório compatível visível. Confira o acesso do App antes de criar um novo.'}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GithubLink href={url}>
          {repository
            ? 'Associar ou criar projeto no GitHub'
            : 'Criar repositório no GitHub'}
        </GithubLink>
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

function Options({
  result,
  suggested,
  choose,
  reload,
}: {
  result: Resolution;
  suggested: string;
  choose: (choice: Choice) => void;
  reload: () => void;
}) {
  const { owner, repositories, repository, projects, stale } = result;
  return (
    <div className="space-y-3">
      {stale && (
        <p role="status">
          O destino salvo não está mais disponível. Escolha novamente.
        </p>
      )}
      {repositories.length > 0 && (
        <div className="grid items-end gap-3 sm:grid-cols-2">
          {repositories.length > 1 || !repository ? (
            <EzSearchSelect
              label="Repositório"
              placeholder="Buscar repositório"
              options={repositories.map((name) => ({
                value: name,
                label: name,
              }))}
              value={repository ?? ''}
              onChange={(name) => choose({ repository: name })}
            />
          ) : (
            <div className="min-w-0">
              <p className="text-xs text-gray-600">Repositório</p>
              <p className="py-2 [overflow-wrap:anywhere]">{repository}</p>
            </div>
          )}
          {repository && projects.length > 0 && (
            <EzSearchSelect
              label="Projeto"
              placeholder="Buscar projeto"
              options={projects.map((project) => ({
                value: String(project.number),
                label: project.title + ' · #' + project.number,
              }))}
              value={result.projectNumber ? String(result.projectNumber) : ''}
              onChange={(value) =>
                choose({ repository, projectNumber: Number(value) })
              }
            />
          )}
        </div>
      )}
      {(!repositories.length || (repository && !projects.length)) && (
        <MissingResource
          owner={owner}
          repository={repository}
          suggested={suggested}
          reload={reload}
        />
      )}
    </div>
  );
}

function selected(result?: Resolution): SavedDestination | null {
  if (!result?.repository || !result.projectNumber || result.stale) return null;
  const project = result.projects.find(
    (item) => item.number === result.projectNumber,
  );
  if (!project) return null;
  return {
    owner: result.owner,
    repository: result.repository,
    projectNumber: project.number,
    projectTitle: project.title,
  };
}

export function TechnicalDestination({
  path,
  userId,
  suggested,
  saved,
}: Props) {
  const [choice, setChoice] = useState<Choice>({});
  const [editing, setEditing] = useState(false);
  const [version, setVersion] = useState(0);
  // A consulta pode salvar o par único no Aponta. Não a repita por foco ou reconexão.
  const query = useQuery({
    queryKey: ['technical-destination', userId, path, choice, version],
    queryFn: async () => (await api.post<Resolution>(path, choice)).data,
    enabled: !saved || editing || version > 0,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  function resolve(next: Choice, edit = false) {
    setEditing(edit);
    setChoice(next);
    setVersion((v) => v + 1);
  }
  const current = version === 0 && saved ? saved : selected(query.data);
  if (current && !editing)
    return <Saved destination={current} edit={() => resolve({}, true)} />;
  if (query.isError) {
    const conflict =
      isAxiosError(query.error) && query.error.response?.status === 409;
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="alert" className="text-gray-800">
          {conflict
            ? 'Confira o acrônimo e o tipo desta entrega antes de consultar novamente.'
            : 'Não foi possível consultar o destino. Confira o acesso do GitHub App.'}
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
  if (!query.data) return <EzSpinner label="Consultando destinos no GitHub…" />;
  return (
    <div className="space-y-2">
      {!current && !query.data.repository && (
        <p className="text-sm text-gray-600 [overflow-wrap:anywhere]">
          Nome sugerido ·{' '}
          <code className="inline-block max-w-full">{suggested}</code>
        </p>
      )}
      <Options
        result={query.data}
        suggested={suggested}
        choose={(next) => resolve(next)}
        reload={() => resolve(choice)}
      />
      {editing && current && (
        <EzButton
          variant="tertiary"
          className="text-brand-800"
          size="small"
          label="Manter destino"
          onClick={() => setEditing(false)}
        />
      )}
    </div>
  );
}
