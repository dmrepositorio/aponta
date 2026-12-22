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
