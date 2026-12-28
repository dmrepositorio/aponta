import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { EzTypedTimeInput } from './EzTypedTimeInput';

/** Horário por digitação: `0800` vira `08:00`. Para escolher num relógio, use o EzTimeInput. */
const meta: Meta<typeof EzTypedTimeInput> = {
  title: 'DS/EzTypedTimeInput',
  component: EzTypedTimeInput,
  tags: ['autodocs'],
};
export default meta;

type Story = StoryObj<typeof EzTypedTimeInput>;

export const Interactive: Story = {
  render: () => {
    function WorklogStartDemo() {
      const [startTime, setStartTime] = useState('08:30');
      return (
        <EzTypedTimeInput
          id="typed-time-interactive"
          label="Início do apontamento"
          value={startTime}
          onTimeChange={setStartTime}
        />
      );
    }
    return <WorklogStartDemo />;
  },
};

export const SomenteLeitura: Story = {
  args: {
    id: 'typed-time-readonly',
    label: 'Início do apontamento',
    value: '09:00',
    readOnly: true,
    onTimeChange: () => undefined,
  },
};
