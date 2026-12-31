import { useMemo, useState } from 'react';
import type { DragStart, DropResult } from '@hello-pangea/dnd';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import type { Ticket, TicketStatus } from '../../hooks/useTickets';
import type { DeskStage } from '../MesaStagesEditor';
import { priorityLabels, statusLabels } from './TicketCard';
import type { TicketKanbanCardVisibleFields } from './TicketKanbanCard';
import { useAuthStore } from '../../stores/authStore';
import { EzAlert, EzSelect, EzSpinner } from '../ds';
import { cn } from '../ds/utils';
import { useUserScreenConfig } from '../../hooks/useUserScreenConfig';
import {
  DEFAULT_KANBAN_FIELD_VISIBILITY,
  FINAL_STATUSES,
  KANBAN_BOARD_CLASS,
  NO_STAGE_COLUMN_ID,
  statusColumns,
  type ServiceDesk,
} from './ticketKanbanCommon';
import { applySort } from './ticketKanbanSort';
import { getAllowedStageIds, stageColumnIdFor } from './ticketKanbanStageRules';
import {
  TicketKanbanControls,
  TicketKanbanNavigation,
} from './TicketKanbanNavigation';
import { TicketKanbanAgentAvatars } from './TicketKanbanAgentAvatars';
import { TicketKanbanConfigMenu } from './TicketKanbanConfigMenu';
import { TicketKanbanDynamicBoard } from './TicketKanbanDynamicBoard';
import { TicketKanbanLoadingBoard } from './TicketKanbanLoadingBoard';
import { TicketKanbanSortMenu } from './TicketKanbanSortMenu';
import { TicketKanbanStageBoard } from './TicketKanbanStageBoard';
import { TicketKanbanStatusBoard } from './TicketKanbanStatusBoard';
import { useTicketKanbanMoveMutations } from './useTicketKanbanMoveMutations';

// Issue 668: o quadro guarda o estado (mesa, filtros, ordenação, menus, arrasto, recolhimento),
// as consultas e os tratadores de arrastar; constantes, regras, menus e quadros estão em arquivos
// TicketKanban*/ticketKanban* desta pasta.
interface TicketKanbanProps {
  tickets: Ticket[];
  isLoading: boolean;
  isError: boolean;
  onDeskChange?: (desk: string) => void;
  initialServiceDeskId?: string;
}

export function TicketKanban({
  tickets,
  isLoading,
  isError,
  initialServiceDeskId,
  onDeskChange,
}: TicketKanbanProps) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const isClient = user?.role === 'CLIENT';

  const [localDesk, setLocalDesk] = useState(initialServiceDeskId ?? '');
  const selectedDeskId = onDeskChange
    ? (initialServiceDeskId ?? '')
    : localDesk;
  const stageMode = Boolean(selectedDeskId);

  // D6c "Configurações": Agrupar por (Estágio padrão, Status, Responsável,
  // Prioridade), persisted per user. "Estágio" only applies while a Mesa is
  // selected — falls back to "Status" otherwise (same as the pre-D6c
  // behavior), so switching Mesa off never leaves the board stuck on an
  // ungroupable dimension.
  const initialGroup = user?.role === 'AGENT_MASTER' ? 'agent' : 'stage';
  const {
    config: kanbanConfig,
    isLoading: isConfigLoading,
    setGroupBy,
    setColumnVisibility,
    setColumnCollapsed,
  } = useUserScreenConfig('tickets-kanban', {
    groupBy: initialGroup,
    grid: {
      columnVisibility: DEFAULT_KANBAN_FIELD_VISIBILITY,
      density: 'compact',
    },
  });
  const groupBy = kanbanConfig.groupBy || initialGroup;
  const effectiveGroupBy =
    groupBy === 'stage' && !stageMode ? 'status' : groupBy;
  const visibleCardFields: TicketKanbanCardVisibleFields =
    kanbanConfig.grid.columnVisibility;

  // D6a: fila de avatares dos agentes presentes no board inteiro (não só os
  // visíveis após outros filtros), clique alterna filtro por agente (multi).
  const [selectedAgentIds, setSelectedAgentIds] = useState<Set<string>>(
    new Set(),
  );
  const presentAgents = useMemo(() => {
    const byId = new Map<string, { id: string; name: string }>();
    tickets.forEach((t) => {
      if (t.agent) byId.set(t.agent.id, t.agent);
    });
    return Array.from(byId.values());
  }, [tickets]);
  const toggleAgentFilter = (agentId: string) => {
    setSelectedAgentIds((prev) => {
      const next = new Set(prev);
      if (next.has(agentId)) next.delete(agentId);
      else next.add(agentId);
      return next;
    });
  };
  const visibleTickets = useMemo(
    () =>
      selectedAgentIds.size === 0
        ? tickets
        : tickets.filter((t) => t.agentId && selectedAgentIds.has(t.agentId)),
    [tickets, selectedAgentIds],
  );

  // D6b "Ordenar": reorders cards within each column; purely client-side,
  // not persisted (session-local).
  const [sortField, setSortField] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [openMenu, setOpenMenu] = useState<'sort' | 'config' | null>(null);
  const setSortMenuOpen = (open: boolean) => setOpenMenu(open ? 'sort' : null);
  const setConfigMenuOpen = (open: boolean) =>
    setOpenMenu(open ? 'config' : null);
  const handleSortFieldClick = (field: string) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const { data: serviceDesks = [] } = useQuery({
    queryKey: ['service-desks'],
    queryFn: async () => {
      const { data } = await api.get<ServiceDesk[]>('/service-desks');
      return data;
    },
  });

  const [dropError, setDropError] = useState<string | null>(null);
  // Set of column ids the currently-dragged card may be dropped on
  // (including its own origin column, so same-column reordering/no-op stays
  // enabled). `null` while nothing is being dragged.
  const [draggingAllowedColumnIds, setDraggingAllowedColumnIds] =
    useState<Set<string> | null>(null);
  // O encaixe `proximity` devolve cada passo da rolagem automática do arrastar ao ponto de
  // encaixe e o quadro não anda até a borda (medido em Chromium, DMTE-527 AC-09): sem encaixe enquanto arrasta.
  const [isDragging, setIsDragging] = useState(false);
  const draggableBoardClass = cn(KANBAN_BOARD_CLASS, isDragging && 'snap-none');

  // TiFlux parity: columns (status or stage) can be individually collapsed
  // to a thin strip, independent of which mesa/mode is active. Keyed by
  // column id, so the map is naturally shared across both render modes.
  // DMTE-527: guarda só a escolha do usuário (no servidor, mapa `collapsed`); coluna sem
  // entrada usa o padrão (Resolvido, Fechado e estágios finais recolhidos) e id de coluna que
  // não existe mais nunca entra na conta, porque só as colunas desenhadas são consultadas.
  const isColumnCollapsed = (columnId: string, byDefault: boolean) =>
    kanbanConfig.collapsed[columnId] ?? byDefault;
  const toggleColumnCollapsed = (columnId: string, collapsed: boolean) =>
    setColumnCollapsed(columnId, !collapsed);

  const {
    data: stages = [],
    isLoading: isStagesLoading,
    isError: isStagesError,
  } = useQuery({
    queryKey: ['service-desk-stages', selectedDeskId],
    queryFn: async () => {
      const { data } = await api.get<DeskStage[]>(
        `/service-desks/${selectedDeskId}/stages`,
      );
      return data;
    },
    enabled: stageMode,
  });

  const { mutateStatus, mutateStage } = useTicketKanbanMoveMutations({
    queryClient,
    setDropError,
  });

  const onDragStart = (start: DragStart) => {
    setIsDragging(true);
    if (!stageMode) return;
    const ticket = tickets.find((t) => t.id === start.draggableId);
    if (!ticket) return;
    const allowed = getAllowedStageIds(ticket, stages);
    allowed.add(start.source.droppableId);
    setDraggingAllowedColumnIds(allowed);
  };

  const onDragEnd = (result: DropResult) => {
    const { destination, source, draggableId } = result;
    setIsDragging(false);
    setDraggingAllowedColumnIds(null);

    if (!destination) return;
    if (destination.droppableId === source.droppableId) return; // Same column: no-op

    if (!stageMode) {
      mutateStatus({
        id: draggableId,
        status: destination.droppableId as TicketStatus,
      });
      return;
    }

    if (destination.droppableId === NO_STAGE_COLUMN_ID) return; // No backend operation to unset a stage

    const ticket = tickets.find((t) => t.id === draggableId);
    if (!ticket) return;

    const allowed = getAllowedStageIds(ticket, stages);
    if (!allowed.has(destination.droppableId)) {
      setDropError('Transição de estágio não permitida para este chamado.');
      return;
    }
    setDropError(null);
    mutateStage({ id: draggableId, stageId: destination.droppableId });
  };

  // TiFlux parity: a dedicated "Mesa" dropdown above the columns, always
  // visible regardless of loading/error/fallback state, so switching mesas
  // never requires leaving the Kanban.

  // O texto e a seta herdam a cor do tema sem alterar as opções do menu (DMTE-527 AC-04).
  const mesaSelector = (
    <div
      className={cn(
        'w-full sm:w-auto sm:max-w-xs',
        '[&_div:has(>[role=combobox])]:max-sm:h-11 [&_div:has(>[role=combobox])]:sm:h-[var(--control-height-toolbar)]',
        '[&_div:has(>[role=combobox])]:border-brand-500 [&_div:has(>[role=combobox])]:hover:border-brand-700 [&_div:has(>[role=combobox])]:hover:bg-brand-50',
        'text-brand-700 [&_[role=combobox]]:text-inherit [&_[role=combobox]_svg]:text-inherit',
      )}
    >
      <label htmlFor="kanban-mesa-select" className="sr-only">
        Mesa
      </label>
      <EzSelect
        id="kanban-mesa-select"
        aria-label="Mesa"
        data-testid="kanban-mesa-select"
        value={selectedDeskId}
        onChange={(e) => {
          setSelectedAgentIds(new Set());
          setDropError(null);
          (onDeskChange ?? setLocalDesk)(e.target.value);
        }}
      >
        <option value="">Mesa: Todas</option>
        {serviceDesks.map((desk) => (
          <option key={desk.id} value={desk.id}>
            Mesa: {desk.name}
          </option>
        ))}
      </EzSelect>
    </div>
  );

  // Os avatares mantêm o filtro múltiplo de agentes. Agrupamento, campos e ordem
  // continuam acessíveis em Opções do quadro quando a tela é estreita.
  const toolbar = (
    <TicketKanbanControls desk={mesaSelector}>
      {presentAgents.length > 0 && (
        <TicketKanbanAgentAvatars
          presentAgents={presentAgents}
          selectedAgentIds={selectedAgentIds}
          toggleAgentFilter={toggleAgentFilter}
        />
      )}
      <div className="flex flex-wrap items-center gap-3 max-[721px]:w-full max-[721px]:justify-between max-[721px]:gap-1">
        <TicketKanbanSortMenu
          openMenu={openMenu}
          setSortMenuOpen={setSortMenuOpen}
          sortField={sortField}
          sortDir={sortDir}
          handleSortFieldClick={handleSortFieldClick}
          setSortField={setSortField}
        />
        <TicketKanbanConfigMenu
          openMenu={openMenu}
          setConfigMenuOpen={setConfigMenuOpen}
          groupBy={groupBy}
          setGroupBy={setGroupBy}
          kanbanConfig={kanbanConfig}
          setColumnVisibility={setColumnVisibility}
        />
      </div>
    </TicketKanbanControls>
  );

  // O recolhimento e o "Agrupar por" mudariam o quadro já desenhado: espera a leitura da preferência.
  if (isLoading || (isConfigLoading && !isError)) {
    return (
      <div className="space-y-3">
        {mesaSelector}
        <TicketKanbanLoadingBoard />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-3">
        {mesaSelector}
        <EzAlert variant="error">Falha ao carregar os chamados.</EzAlert>
      </div>
    );
  }

  if (stageMode && isStagesLoading) {
    return (
      <div className="space-y-3">
        {mesaSelector}
        <div className="flex h-32 items-center justify-center rounded-lg border border-dashed border-gray-200 bg-surface">
          <EzSpinner label="Carregando estágios da mesa…" />
        </div>
      </div>
    );
  }

  if (stageMode && isStagesError) {
    return (
      <div className="space-y-3">
        {mesaSelector}
        <EzAlert variant="error">
          Falha ao carregar os estágios desta mesa.
        </EzAlert>
      </div>
    );
  }

  if (effectiveGroupBy === 'stage') {
    const orderedStages = [...stages].sort((a, b) => a.position - b.position);
    const hasInitialStage = stages.some((stage) => stage.isInitial);
    const stageColumns = orderedStages.map((stage) => ({
      id: stage.id,
      label: stage.name,
      collapsedByDefault: stage.isFinal,
      tickets: applySort(
        visibleTickets.filter((t) => t.stageId === stage.id),
        sortField,
        sortDir,
      ),
    }));
    stageColumns.push({
      id: NO_STAGE_COLUMN_ID,
      label: 'Sem estágio',
      collapsedByDefault: false,
      tickets: applySort(
        visibleTickets.filter(
          (t) => stageColumnIdFor(t, stages) === NO_STAGE_COLUMN_ID,
        ),
        sortField,
        sortDir,
      ),
    });
    const collapsedIds = stageColumns
      .filter((col) => isColumnCollapsed(col.id, col.collapsedByDefault))
      .map((col) => col.id);

    return (
      <TicketKanbanNavigation
        key={effectiveGroupBy + selectedDeskId}
        columns={stageColumns}
        collapsed={collapsedIds}
        expand={toggleColumnCollapsed}
        toolbar={toolbar}
      >
        {(visible) => (
          <TicketKanbanStageBoard
            dropError={dropError}
            setDropError={setDropError}
            stages={stages}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            draggableBoardClass={draggableBoardClass}
            collapsedIds={collapsedIds}
            stageColumns={visible}
            draggingAllowedColumnIds={draggingAllowedColumnIds}
            isClient={isClient}
            hasInitialStage={hasInitialStage}
            toggleColumnCollapsed={toggleColumnCollapsed}
            visibleCardFields={visibleCardFields}
          />
        )}
      </TicketKanbanNavigation>
    );
  }

  if (effectiveGroupBy === 'status') {
    // Groups by the generic `status` enum (visão "todas as mesas", ou Status
    // escolhido explicitamente em Configurações mesmo com uma Mesa ativa).
    const grouped = statusColumns.reduce(
      (acc, col) => {
        acc[col] = applySort(
          visibleTickets.filter((t) => t.status === col),
          sortField,
          sortDir,
        );
        return acc;
      },
      {} as Record<TicketStatus, Ticket[]>,
    );

    const collapsedIds = statusColumns.filter((col) =>
      isColumnCollapsed(col, FINAL_STATUSES.includes(col)),
    );

    return (
      <TicketKanbanNavigation
        key={effectiveGroupBy + selectedDeskId}
        columns={statusColumns.map((id) => ({
          id,
          label: statusLabels[id],
          tickets: grouped[id],
        }))}
        collapsed={collapsedIds}
        expand={toggleColumnCollapsed}
        toolbar={toolbar}
      >
        {(visible) => (
          <TicketKanbanStatusBoard
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            draggableBoardClass={draggableBoardClass}
            collapsedIds={collapsedIds}
            grouped={grouped}
            visibleStatuses={visible.map((col) => col.id)}
            isClient={isClient}
            toggleColumnCollapsed={toggleColumnCollapsed}
            visibleCardFields={visibleCardFields}
          />
        )}
      </TicketKanbanNavigation>
    );
  }

  // D6c: Agrupar por Responsável ou Prioridade — visão somente leitura
  // (nenhuma dessas dimensões tem uma operação de arrastar-para-mudar no
  // backend atual, diferente de Estágio/Status).
  const dynamicColumns =
    effectiveGroupBy === 'agent'
      ? (() => {
          const byAgent = new Map<
            string,
            { label: string; tickets: Ticket[] }
          >();
          visibleTickets.forEach((t) => {
            const key = t.agent?.id ?? '__unassigned__';
            const label = t.agent?.name ?? 'Não atribuído';
            const bucket = byAgent.get(key) ?? { label, tickets: [] };
            bucket.tickets.push(t);
            byAgent.set(key, bucket);
          });
          return Array.from(byAgent.entries()).map(
            ([id, { label, tickets: colTickets }]) => ({
              id,
              label,
              tickets: applySort(colTickets, sortField, sortDir),
            }),
          );
        })()
      : (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((priority) => ({
          id: priority,
          label: priorityLabels[priority],
          tickets: applySort(
            visibleTickets.filter((t) => t.priority === priority),
            sortField,
            sortDir,
          ),
        }));

  return (
    <TicketKanbanNavigation
      key={effectiveGroupBy + selectedDeskId}
      columns={dynamicColumns}
      toolbar={toolbar}
    >
      {(visible) => (
        <TicketKanbanDynamicBoard
          dynamicColumns={visible}
          visibleCardFields={visibleCardFields}
        />
      )}
    </TicketKanbanNavigation>
  );
}
