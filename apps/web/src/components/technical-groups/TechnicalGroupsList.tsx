import { ChevronRight, Plus, Search } from 'lucide-react';
import {
  EzButton,
  EzCardItem,
  EzListItem,
  EzSpinner,
  EzTextInput,
} from '../ds';
// O EzEmptyCard do barrel (EzCardItem) não tem variant de erro nem onRetry; o standalone tem.
import { EzEmptyCard } from '../ds/EzEmptyCard';
import type { TechnicalGroupListItem } from '../../hooks/useTechnicalGroups';
import { plural } from './technicalGroupsCommon';

// Lista de grupos da TechnicalGroupsPage: busca, carregando, erro, vazio, sem resultado e as
// linhas (issue 643). A busca, o grupo escolhido e o modal de criação são estado da página,
// porque o cabeçalho e o modal também os usam; aqui só chegam por props.
export function TechnicalGroupsList({
  groups,
  isLoading,
  isError,
  refetch,
  query,
  setQuery,
  visibleGroups,
  setSelectedGroupId,
  setIsCreateOpen,
}: {
  groups: TechnicalGroupListItem[] | undefined;
  isLoading: boolean;
  isError: boolean;
  refetch: () => Promise<unknown>;
  query: string;
  setQuery: (query: string) => void;
  visibleGroups: TechnicalGroupListItem[];
  setSelectedGroupId: (groupId: string) => void;
  setIsCreateOpen: (isOpen: boolean) => void;
}) {
  return (
    <EzCardItem flat className="overflow-hidden p-0">
      {groups && groups.length > 0 && (
        <div className="flex items-center justify-between gap-3 border-b border-gray-100 px-4 py-3">
          <div className="w-full max-w-xs">
            <EzTextInput
              type="search"
              size="slim"
              aria-label="Buscar grupo"
              placeholder="Buscar grupo"
              leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <EzButton
            size="small"
            leftIcon={Plus}
            onClick={() => setIsCreateOpen(true)}
          >
            Novo grupo
          </EzButton>
        </div>
      )}

      {isLoading ? (
        <div className="p-8">
          <EzSpinner label="Carregando grupos…" />
        </div>
      ) : isError && !groups ? (
        <EzEmptyCard
          variant="error"
          title="Não foi possível carregar os grupos."
          onRetry={() => void refetch()}
        />
      ) : !groups || groups.length === 0 ? (
        <EzEmptyCard
          title="Nenhum grupo de atendentes cadastrado."
          action={
            <EzButton
              size="small"
              leftIcon={Plus}
              onClick={() => setIsCreateOpen(true)}
            >
              Novo grupo
            </EzButton>
          }
        />
      ) : visibleGroups.length === 0 ? (
        <EzEmptyCard
          icon={Search}
          title="Nenhum grupo encontrado"
          description="Tente outro nome."
          action={
            <EzButton
              variant="secondary"
              size="small"
              label="Limpar busca"
              onClick={() => setQuery('')}
            />
          }
        />
      ) : (
        <div className="divide-y divide-gray-100 p-2">
          {visibleGroups.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => setSelectedGroupId(group.id)}
              className="block w-full text-left"
            >
              <EzListItem
                description={group.description ?? undefined}
                className="rounded-[8px]"
                trailing={
                  <>
                    {group._count && (
                      <span className="flex items-center gap-1.5 text-[12px] font-medium text-gray-500">
                        <span>
                          {plural(group._count.members, 'membro', 'membros')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {plural(
                            group._count.serviceDeskLinks,
                            'mesa',
                            'mesas',
                          )}
                        </span>
                      </span>
                    )}
                    <ChevronRight
                      className="h-4 w-4 text-gray-400"
                      aria-hidden="true"
                      data-testid="group-row-chevron"
                    />
                  </>
                }
              >
                {group.name}
              </EzListItem>
            </button>
          ))}
        </div>
      )}
    </EzCardItem>
  );
}
