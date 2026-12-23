import {
  MemoryRouter,
  Route,
  Routes,
  useNavigate,
  useParams,
} from 'react-router-dom';
import type { Ticket } from '../../hooks/useTickets';
import type { UserScreenConfig } from '../../hooks/useUserScreenConfig';
import {
  TicketColumnFilterProvider,
  TicketColumnFilterSummary,
} from '../tickets/TicketColumnFilters';
import {
  ticketFilterColumns,
  type TicketFilterColumn,
  type TicketColumnFilters,
} from '../../lib/ticketColumnFilters';
import { TicketListPagination } from '../tickets/TicketListPagination';
import { TicketListView } from '../tickets/TicketList';
import { DEFAULT_COLUMN_VISIBILITY } from '../tickets/ticketListColumns';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { buildOrganizationMainColumns } from '../organizations/organizationColumns';
import type { Organization } from '../organizations/organizationsPageTypes';
import { EzEntityGrid } from './EzEntityGrid';
import { EzTextInput } from './EzTextInput';
import { EzModal } from './EzModal';
import { ActiveTag } from '../ActiveTag';

const clients: Organization[] = [
  'Aurora',
  'Boreal',
  'Cedro',
  'Delta',
  'Estação',
  'Farol',
  'Girassol',
  'Horizonte',
  'Ipê',
  'Jardim',
  'Luar',
  'Maré',
].map((name, index) => ({
  id: String(index),
  name,
  active: index % 3 !== 1,
  _count: { users: index + 1 },
}));

function ClientList() {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Organization[]>([]);
  const [detail, setDetail] = useState<Organization>();
  const rows = useMemo(
    () =>
      clients.filter(({ name }) =>
        name
          .toLocaleLowerCase('pt-BR')
          .includes(search.trim().toLocaleLowerCase('pt-BR')),
      ),
    [search],
  );
  const columns = useMemo(() => {
    const main = buildOrganizationMainColumns({
      openDetail: (id) => setDetail(clients.find((org) => org.id === id)),
      inlinePatchMutation: { mutate: () => undefined },
    });
    return main.filter(
      (col) =>
        ('accessorKey' in col && col.accessorKey === 'name') ||
        col.id === 'status' ||
        col.id === 'clientes',
    );
  }, []);
  return (
    <main className="min-h-dvh w-full bg-gray-80 p-2 sm:p-5 lg:p-8">
      <section className="rounded-xl border border-gray-200 bg-white p-3 sm:p-6">
        <h1 className="text-xl font-semibold text-gray-900">Organizações</h1>
        <p className="mt-1 text-sm text-gray-700">
          Arraste o título para mover a coluna ou a divisória à direita para
          ajustar a largura. Os dados são fictícios.
        </p>
        <div className="my-5 flex flex-wrap items-end justify-between gap-3">
          <div className="w-full sm:max-w-sm">
            <EzTextInput
              type="search"
              label="Buscar cliente"
              placeholder="Digite o nome"
              leftIcon={<Search aria-hidden="true" size={16} />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <p
            role="status"
            className="max-w-full break-words text-sm text-gray-700"
          >
            {selected.length
              ? 'Seleção atual — ' + selected.map((org) => org.name).join(', ')
              : 'Nenhum cliente selecionado'}
          </p>
        </div>
        <EzEntityGrid
          tableLabel="Organizações"
          columns={columns}
          data={rows}
          getRowId={(org) => org.id}
          selectable
          showRowNumbers
          compactBelowSm
          enableColumnGrouping={false}
          zebraStriping
          showStatusBar={false}
          pageSize={5}
          pageSizeOptions={[5, 10, 20]}
          onSelectionChange={setSelected}
        />
        <EzModal
          isOpen={!!detail}
          onClose={() => setDetail(undefined)}
          title={detail?.name}
          maxWidth="sm"
        >
          {detail && (
            <div className="flex items-center justify-between gap-3">
              <ActiveTag active={!!detail.active} />
              <span>
                {detail._count?.users}{' '}
                {detail._count?.users === 1 ? 'usuário' : 'usuários'}
              </span>
            </div>
          )}
        </EzModal>
      </section>
    </main>
  );
}

export default {
  title: 'DS/Leis de UI/Listagens',
  id: 'ds-leis-de-ui-listagens',
  component: ClientList,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof ClientList>;

export const Organizacoes: StoryObj<typeof ClientList> = {};

const subjects = [
  'Impressora sem conexão',
  'Acesso ao portal',
  'Atualizar cadastro',
  'Configurar monitor',
  'Restaurar arquivo',
];
const samples: Ticket[] = Array.from({ length: 45 }, (_, index) => ({
  id: String(index),
  protocol: 'AP-2026-' + String(index + 1).padStart(4, '0'),
  title:
    subjects[index % subjects.length] +
    (index >= subjects.length ? ' · ' + (index + 1) : ''),
  description: '',
  status: index % 2 ? 'IN_PROGRESS' : 'OPEN',
  priority: index % 2 ? 'HIGH' : 'MEDIUM',
  source: index % 2 ? 'EMAIL' : 'WEB',
  requesterId: 'user-' + index,
  requester: {
    id: 'user-' + index,
    name: 'Pessoa ' + (index + 1),
    email: 'pessoa' + index + '@example.org',
    organizationId: clients[index % clients.length].id,
    organization: clients[index % clients.length],
  },
  agentId: null,
  serviceDeskId: 'desk',
  stage: { id: '1', name: 'Triagem', isInitial: true, isFinal: false },
  responseDeadline: null,
  resolveDeadline: null,
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}));

function detailedTickets(): Ticket[] {
  const now = Date.now();
  const hoursFromNow = (hours: number) =>
    new Date(now + hours * 3600000).toISOString();
  return samples.slice(0, 3).map((ticket, index) => {
    const paused = index === 2;
    return {
      ...ticket,
      title: [
        'Ajustes nas configurações gerais',
        'Como melhorar o desempenho da consulta de pedidos no portal?',
        'Acesso ao portal',
      ][index],
      priority: paused ? 'MEDIUM' : index ? 'CRITICAL' : 'HIGH',
      status: paused ? 'PENDING_SANKHYA' : 'ESCALATED',
      stage: { id: '2', name: 'Pendente', isInitial: false, isFinal: false },
      serviceDesk: { id: 'desk', name: 'Suporte Geral' },
      createdAt: hoursFromNow(-120 - index * 72),
      updatedAt: hoursFromNow(-24 - index * 12),
      responseDeadline: hoursFromNow(paused ? -5 : -96 - index * 72),
      resolveDeadline: hoursFromNow(paused ? 11 : -88 - index * 72),
      responseSlaStatus: paused ? 'ON_TRACK' : 'BREACHED',
      resolveSlaStatus: paused ? 'ON_TRACK' : 'BREACHED',
      slaPausedAt: paused ? hoursFromNow(-12) : null,
    };
  });
}

function TicketPreview({ tickets }: { tickets: Ticket[] }) {
  const { id } = useParams();
  const navigate = useNavigate();
  return (
    <EzModal
      isOpen
      onClose={() => navigate(-1)}
      title={tickets.find((ticket) => ticket.id === id)?.title}
    >
      <p>Chamado de demonstração.</p>
    </EzModal>
  );
}

function sampleValue(ticket: Ticket, column: TicketFilterColumn) {
  return (
    {
      number: ticket.protocol,
      title: ticket.title,
      client: ticket.requester?.organization?.name,
      origin: ticket.source,
      priority: ticket.priority,
      status: ticket.status,
      stage: ticket.stage?.name,
      serviceDesk: ticket.serviceDesk?.displayName ?? ticket.serviceDesk?.name,
      resourceGroup: ticket.resourceGroup,
      agent: ticket.agent?.name,
      requester: ticket.requester?.name,
      requesterEmail: ticket.requester?.email,
    }[column] ?? ''
  );
}

function TicketDemo({ detailed = false }: { detailed?: boolean }) {
  const [initialTickets] = useState(() =>
    detailed ? detailedTickets() : samples,
  );
  const columnVisibility = detailed
    ? {
        ...DEFAULT_COLUMN_VISIBILITY,
        serviceDesk: true,
        requester: true,
        createdAt: true,
        updatedAt: true,
        responseDeadline: true,
      }
    : DEFAULT_COLUMN_VISIBILITY;
  const [config, setConfig] = useState<UserScreenConfig>({
    grid: { columnVisibility, density: 'compact' },
    groupBy: 'none',
    viewMode: 'GRID',
    form: { layout: 'CASCADE' },
    savedFilters: [],
    collapsed: {},
  });
  const [items, setItems] = useState(initialTickets);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [columnFilters, setColumnFilters] = useState<TicketColumnFilters>();
  function updateColumns(next?: TicketColumnFilters) {
    setColumnFilters(next);
    setPage(1);
  }
  const searched = items.filter((ticket) =>
    [ticket.title, ticket.protocol]
      .join(' ')
      .toLocaleLowerCase('pt-BR')
      .includes(search.trim().toLocaleLowerCase('pt-BR')),
  );
  function matching(except?: TicketFilterColumn) {
    return searched.filter((item) =>
      ticketFilterColumns.every(
        (key) =>
          key === except ||
          !columnFilters?.[key] ||
          columnFilters[key].includes(sampleValue(item, key)),
      ),
    );
  }
  async function loadValues(column: TicketFilterColumn) {
    const counts = new Map<string, number>();
    for (const ticket of matching(column)) {
      const key = sampleValue(ticket, column);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts, ([value, count]) => ({ value, count })).sort(
      (a, b) => a.value.localeCompare(b.value, 'pt-BR'),
    );
  }
  const filtered = matching();
  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));

  return (
    <MemoryRouter initialEntries={['/tickets']}>
      <main
        className={
          detailed
            ? 'min-h-dvh bg-gray-80 p-2 sm:p-4'
            : 'min-h-dvh w-full bg-gray-80 p-2 sm:p-5 lg:p-8'
        }
      >
        <section
          className={
            detailed
              ? ''
              : 'rounded-xl border border-gray-200 bg-white p-3 sm:p-6'
          }
        >
          <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Chamados</h1>
              <p className="mt-1 text-sm text-gray-700">
                {!detailed && (
                  <span className="hidden sm:inline">
                    Arraste o cabeçalho para mover a coluna ou a borda direita
                    para ajustar a largura. Clique no nome para ordenar e no
                    funil para filtrar.{' '}
                  </span>
                )}
                Dados fictícios. As mudanças duram até recarregar a
                demonstração.
              </p>
            </div>
            <div className="w-full max-w-sm">
              <EzTextInput
                type="search"
                label="Buscar chamado"
                placeholder="Título ou número"
                leftIcon={<Search aria-hidden="true" size={16} />}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </header>
          <TicketColumnFilterSummary
            filters={columnFilters}
            onChange={updateColumns}
          />
          <TicketColumnFilterProvider
            filters={columnFilters}
            onChange={updateColumns}
            load={loadValues}
          >
            <TicketListView
              totalPages={totalPages}
              hasFilters={Boolean(search || columnFilters)}
              onResetFilters={() => {
                updateColumns();
                setSearch('');
                setPage(1);
              }}
              tickets={filtered.slice((page - 1) * limit, page * limit)}
              isLoading={false}
              onSortChange={(field, direction) => {
                setPage(1);
                if (!field) {
                  setItems(initialTickets);
                  return;
                }
                const value = (ticket: Ticket) =>
                  String(
                    (
                      {
                        organizationName: ticket.requester?.organization?.name,
                        stageName: ticket.stage?.name,
                        agentName: ticket.agent?.name,
                        serviceDeskName: ticket.serviceDesk?.name,
                        requesterName: ticket.requester?.name,
                        requesterEmail: ticket.requester?.email,
                      } as Record<string, unknown>
                    )[field] ??
                      ticket[field as keyof Ticket] ??
                      '',
                  );
                setItems(
                  [...initialTickets].sort(
                    (a, b) =>
                      value(a).localeCompare(value(b), 'pt-BR') *
                      (direction === 'asc' ? 1 : -1),
                  ),
                );
              }}
              preferences={{
                config,
                isLoading: false,
                setColumnSizing: (columnSizing) =>
                  setConfig((prev) => ({
                    ...prev,
                    grid: { ...prev.grid, columnSizing },
                  })),
                resetColumns: (source) => {
                  const grid = source ?? {
                    density: config.grid.density,
                    columnVisibility: DEFAULT_COLUMN_VISIBILITY,
                  };
                  setConfig((prev) => ({ ...prev, grid }));
                  return grid;
                },
                setColumnOrder: (columnOrder) =>
                  setConfig((prev) => ({
                    ...prev,
                    grid: { ...prev.grid, columnOrder },
                  })),
                setGroupBy: (groupBy) =>
                  setConfig((prev) => ({ ...prev, groupBy })),
                setColumnVisibility: (next) =>
                  setConfig((prev) => ({
                    ...prev,
                    grid: {
                      ...prev.grid,
                      columnVisibility:
                        typeof next === 'function'
                          ? next(prev.grid.columnVisibility)
                          : next,
                    },
                  })),
              }}
            />
          </TicketColumnFilterProvider>
          <TicketListPagination
            meta={{ page, limit, totalPages, total: filtered.length }}
            page={page}
            onChange={(next, size) => {
              setLimit(size);
              setPage(next);
            }}
          />
          <Routes>
            <Route path="/tickets" element={null} />
            <Route
              path="/tickets/:id"
              element={<TicketPreview tickets={items} />}
            />
          </Routes>
        </section>
      </main>
    </MemoryRouter>
  );
}
export const Chamados: StoryObj<typeof ClientList> = {
  render: () => <TicketDemo />,
};

export const ChamadosDetalhado: StoryObj<typeof ClientList> = {
  name: 'Chamados · 13 colunas',
  render: () => <TicketDemo detailed />,
};
