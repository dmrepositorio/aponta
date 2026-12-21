import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { EzMultiSelect } from './EzMultiSelect';
import { EzSearch } from './EzSearch';
import { EzSearchSelect } from './EzSearchSelect';
import { EzSelect } from './EzSelect';

const clients = [
  { value: 'sul', label: 'Cooperativa de Serviços de São José — Unidade Sul' },
  {
    value: 'norte',
    label: 'Cooperativa de Serviços de São José — Unidade Norte',
  },
  { value: 'centro', label: 'Associação de Comércio — Centro' },
];
const desks = [
  { value: 'financeiro', label: 'Financeiro e negociação de contratos' },
  { value: 'suporte', label: 'Suporte técnico e manutenção de equipamentos' },
  { value: 'infra', label: 'Infraestrutura de redes e telefonia' },
];
const categories = [
  { value: 'acesso', label: 'Permissões de acesso' },
  { value: 'contratos', label: 'Renovação de contratos' },
  { value: 'integracao', label: 'Integração entre sistemas' },
];

function TicketFilters() {
  const [client, setClient] = useState<string | number | null>('sul');
  const [desk, setDesk] = useState('');
  const [selected, setSelected] = useState<(string | number)[]>([]);
  return (
    <main className="min-h-screen bg-gray-50 px-3 py-6 sm:p-8">
      <section className="rounded-[16px] border border-gray-200 bg-white p-4 sm:p-6">
        <h1 className="text-xl font-semibold text-gray-900">
          Filtros de chamados
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Procure por “sao jose” e escolha a filial pelo final do nome.
        </p>
        <div className="mt-6 grid grid-cols-1 items-start gap-6 md:grid-cols-2 xl:grid-cols-4">
          <EzSearch
            label="Cliente"
            placeholder="Buscar cliente..."
            options={clients}
            value={client}
            onChange={setClient}
          />
          <EzSearchSelect
            label="Mesa"
            placeholder="Buscar mesa..."
            options={desks}
            value={desk}
            onChange={setDesk}
          />
          <EzMultiSelect
            label="Categorias"
            placeholder="Buscar categorias..."
            options={categories}
            value={selected}
            onChange={setSelected}
          />
          <EzSelect label="Situação" defaultValue="todas">
            <option value="todas">Todas</option>
            <option value="aberto">Em atendimento</option>
            <option value="aguardando">
              Aguardando confirmação do solicitante
            </option>
            <option value="finalizado">Concluído</option>
          </EzSelect>
        </div>
        <p
          role="status"
          className="mt-6 border-t border-gray-100 pt-4 text-sm text-gray-700"
        >
          <strong>Cliente selecionado</strong>{' '}
          {clients.find((item) => item.value === client)?.label ??
            'Todos os clientes'}
        </p>
      </section>
    </main>
  );
}

export default {
  title: 'DS/Leis de UI/Seletores',
  component: TicketFilters,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof TicketFilters>;
export const NomesParecidos: StoryObj<typeof TicketFilters> = {};
