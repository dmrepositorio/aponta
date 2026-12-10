import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { EzSearchSelect, EzSearchSelectOption } from './EzSearchSelect';

/**
 * Aponta DS Search Select — escolha única com busca por trecho, sem diferenciar
 * maiúsculas nem acentos. Para listas longas, como a de agentes no chamado.
 * Teclado: setas, Enter e Esc (fecha e volta à escolha anterior).
 */
const meta: Meta<typeof EzSearchSelect> = {
  title: 'DS/EzSearchSelect',
  component: EzSearchSelect,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof EzSearchSelect>;

const agents: EzSearchSelectOption[] = [
  { value: 'u1', label: 'Ana Souza' },
  { value: 'u2', label: 'Bruno Lima' },
  { value: 'u3', label: 'Carla Mendes' },
  { value: 'u4', label: 'Diego Araújo' },
  { value: 'u5', label: 'Elisa Prado', disabled: true },
  { value: 'u6', label: 'Fábio Reis' },
  { value: 'u7', label: 'João Pé' },
  { value: 'u8', label: 'Márcia Souto' },
];

function Controlado(
  props: Partial<React.ComponentProps<typeof EzSearchSelect>>,
) {
  const [value, setValue] = useState(props.value ?? 'u2');
  return (
    <div className="w-72">
      <EzSearchSelect
        label="Atribuído a"
        options={agents}
        {...props}
        value={value}
        onChange={setValue}
      />
    </div>
  );
}

export const Default: Story = {
  render: () => <Controlado />,
};

export const SemEscolha: Story = {
  render: () => <Controlado value="" placeholder="Não atribuído" />,
};

export const Compacto: Story = {
  render: () => <Controlado variant="compact" />,
};

export const Desabilitado: Story = {
  render: () => <Controlado disabled />,
};
