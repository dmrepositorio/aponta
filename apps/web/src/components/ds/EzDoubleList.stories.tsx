import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { EzDoubleList, EzDoubleListItem } from './EzDoubleList';

/**
 * Aponta DS Double List — par de listas (disponíveis/selecionados) com
 * botões para mover itens entre as colunas. Usado para atribuir
 * permissões, vincular técnicos a organizações e selecionar categorias
 * de SLA aplicáveis a um chamado.
 */
const meta: Meta<typeof EzDoubleList> = {
  title: 'DS/EzDoubleList',
  component: EzDoubleList,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof EzDoubleList>;

const tecnicosDisponiveis: EzDoubleListItem[] = [
  { id: 1, label: 'Maria Silva', description: 'Infraestrutura' },
  { id: 2, label: 'João Pereira', description: 'Suporte N1' },
  { id: 3, label: 'Ana Costa', description: 'Redes' },
];

const tecnicosSelecionados: EzDoubleListItem[] = [
  { id: 4, label: 'Carlos Souza', description: 'Suporte N2' },
];

export const Default: Story = {
  args: {
    available: tecnicosDisponiveis,
    selected: tecnicosSelecionados,
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

export const ComLabelsPersonalizadas: Story = {
  args: {
    available: tecnicosDisponiveis,
    selected: tecnicosSelecionados,
    availableLabel: 'Técnicos disponíveis',
    selectedLabel: 'Técnicos atribuídos ao chamado',
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

export const ListaDisponivelVazia: Story = {
  args: {
    available: [],
    selected: tecnicosSelecionados,
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

export const ListaSelecionadaVazia: Story = {
  args: {
    available: tecnicosDisponiveis,
    selected: [],
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

const muitosItens: EzDoubleListItem[] = Array.from({ length: 30 }, (_, i) => ({
  id: 100 + i,
  label: `Usuário ${String(i + 1).padStart(2, '0')}`,
  description: `usuario${i + 1}@exemplo.com`,
}));

/** Busca em cada lista (padrão); digite para filtrar por nome ou descrição. */
export const ComBusca: Story = {
  args: {
    available: muitosItens,
    selected: tecnicosSelecionados,
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

/**
 * `onAvailableSearch` liga a busca remota da lista disponível: o componente avisa o texto digitado e não
 * filtra mais `available` (quem usa busca no servidor e faz o debounce). `availableStatus` mostra
 * carregando ou erro no lugar da lista; a busca da lista de selecionados segue local.
 */
export const BuscaRemota: Story = {
  args: {
    available: tecnicosDisponiveis,
    selected: tecnicosSelecionados,
    onAvailableSearch: () => undefined,
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

export const BuscaRemotaCarregando: Story = {
  args: { ...BuscaRemota.args, availableStatus: 'loading' },
};

export const BuscaRemotaComErro: Story = {
  args: { ...BuscaRemota.args, availableStatus: 'error' },
};

/** `searchable={false}` remove as buscas (listas curtas). */
export const SemBusca: Story = {
  args: {
    available: tecnicosDisponiveis,
    selected: tecnicosSelecionados,
    searchable: false,
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

/** `listMaxHeight` define a altura máxima antes da rolagem (padrão 15rem). */
export const AlturaConfiguravel: Story = {
  args: {
    available: muitosItens,
    selected: tecnicosSelecionados,
    listMaxHeight: '24rem',
    onAdd: () => undefined,
    onRemove: () => undefined,
  },
};

export const Interactive: Story = {
  render: () => {
    function Demo() {
      const [available, setAvailable] =
        useState<EzDoubleListItem[]>(tecnicosDisponiveis);
      const [selected, setSelected] =
        useState<EzDoubleListItem[]>(tecnicosSelecionados);

      return (
        <EzDoubleList
          availableLabel="Clientes disponíveis"
          selectedLabel="Clientes vinculados ao contrato"
          available={available}
          selected={selected}
          onAdd={(item) => {
            setAvailable((prev) => prev.filter((i) => i.id !== item.id));
            setSelected((prev) => [...prev, item]);
          }}
          onRemove={(item) => {
            setSelected((prev) => prev.filter((i) => i.id !== item.id));
            setAvailable((prev) => [...prev, item]);
          }}
        />
      );
    }
    return <Demo />;
  },
};
