import { useRef, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { EzButton, EzGridWrapper, EzTextInput } from '../ds';
import { cn, searchKey } from '../ds/utils';
import { EmptyState, Th, TiFluxCard } from './DashboardCards';
import './chatDirectory.css';

const labels = {
  departments: {
    plural: 'departamentos',
    name: 'Departamento',
    search: 'Buscar departamento',
    empty: 'Nenhum departamento encontrado.',
  },
  agents: {
    plural: 'atendentes',
    name: 'Atendente',
    search: 'Buscar atendente ou grupo',
    empty: 'Nenhum atendente encontrado.',
  },
};

interface ChatDirectoryProps<Row> {
  kind: keyof typeof labels;
  rows: Row[];
  nameOf: (row: Row) => string;
  groupOf?: (row: Row) => string;
  columns: {
    label: string;
    numeric?: boolean;
    read: (row: Row) => ReactNode;
  }[];
}

export function ChatDirectory<Row>({
  kind,
  rows,
  nameOf,
  groupOf,
  columns,
}: ChatDirectoryProps<Row>) {
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const copy = labels[kind];
  const title = 'Chats por ' + copy.plural;
  const term = searchKey(query.trim());
  // A API não expõe IDs aqui. Usar a posição original distingue homônimos durante a busca.
  const matches = rows
    .map((row, index) => ({ row, index }))
    .filter(
      ({ row }) =>
        !term ||
        searchKey(nameOf(row)).includes(term) ||
        (groupOf && searchKey(groupOf(row)).includes(term)),
    );
  return (
    <TiFluxCard title={title} bodyClassName="p-0">
      {rows.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 px-4 py-3">
            <div className="min-w-0 max-w-sm flex-auto">
              <EzTextInput
                ref={input}
                type="search"
                aria-label={copy.search}
                placeholder={copy.search}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                leftIcon={<Search aria-hidden="true" size={16} />}
              />
            </div>
            {query && (
              <EzButton
                variant="tertiary"
                size="small"
                aria-label={'Limpar busca de ' + copy.plural}
                onClick={() => {
                  setQuery('');
                  input.current?.focus();
                }}
              >
                Limpar
              </EzButton>
            )}
            <span
              role="status"
              className="ml-auto text-[13px] text-gray-700 tabular-nums"
            >
              {matches.length
                ? matches.length + ' de ' + rows.length
                : copy.empty}
            </span>
          </div>
          {matches.length > 0 && (
            // O cartão já tem borda. Manter apenas os cantos inferiores do wrapper (issue 702).
            <EzGridWrapper
              tableLabel={title}
              className="border-0 rounded-t-none"
              tableClassName={cn(
                'chat-table table-fixed sm:min-w-0 text-[13px]',
                kind === 'departments' ? 'chat-departments' : 'chat-agents',
              )}
            >
              <thead>
                <tr className="bg-gray-80 border-y border-gray-100 text-gray-700">
                  <Th>{copy.name}</Th>
                  {columns.map((col) => (
                    <Th key={col.label} numeric={col.numeric}>
                      {col.label}
                    </Th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {matches.map(({ row, index }) => (
                  <tr key={index} className="hover:bg-gray-80">
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      {nameOf(row)}
                    </td>
                    {columns.map((col) => (
                      <td
                        key={col.label}
                        className={cn(
                          'px-4 py-3 text-gray-700',
                          col.numeric && 'text-right tabular-nums',
                        )}
                      >
                        <span className="chat-field-label" aria-hidden="true">
                          {col.label}
                        </span>
                        {col.read(row) ?? '—'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </EzGridWrapper>
          )}
        </>
      )}
    </TiFluxCard>
  );
}
