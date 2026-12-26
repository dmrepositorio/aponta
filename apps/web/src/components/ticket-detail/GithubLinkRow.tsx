import { CircleDot, ExternalLink, GitPullRequest, Unlink } from 'lucide-react';
import { EzButton, EzTooltip } from '../ds';

export interface GithubLink {
  deliveryId?: string | null;
  id: string;
  repository: string;
  kind: 'ISSUE' | 'PULL_REQUEST';
  number: number;
}

export function reference(link: GithubLink) {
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

export function LinkRow({
  link,
  typeName,
  canManage,
  remove,
  disabled,
}: {
  link: GithubLink;
  typeName?: string;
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
          <span className="text-gray-600">
            {typeName && typeName + ' · '}
            {link.repository}
          </span>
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
