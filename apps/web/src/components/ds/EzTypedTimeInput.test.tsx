import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { EzTypedTimeInput } from './EzTypedTimeInput';

function StartTimeField() {
  const [startTime, setStartTime] = useState('09:30');
  return (
    <>
      <EzTypedTimeInput
        label="Início"
        value={startTime}
        onTimeChange={setStartTime}
      />
      <output>{startTime || 'vazio'}</output>
      <button type="button" onClick={() => setStartTime('10:00')}>
        Atalho
      </button>
    </>
  );
}

describe('EzTypedTimeInput (#729)', () => {
  it('digitar 0800 sobre o horário atual resulta em 08:00', async () => {
    const user = userEvent.setup();
    render(<StartTimeField />);
    await user.tab();
    await user.keyboard('0800');
    expect(screen.getByLabelText('Início')).toHaveValue('08:00');
    expect(screen.getByRole('status')).toHaveTextContent('08:00');
  });

  it('25:00 mostra erro e não vira horário', () => {
    render(<StartTimeField />);
    const input = screen.getByLabelText('Início');
    fireEvent.change(input, { target: { value: '25:00' } });
    expect(screen.getByText('Horário inválido')).toBeInTheDocument();
    expect(input).toHaveValue('25:00');
    expect(screen.getByRole('status')).toHaveTextContent('vazio');
  });

  it('horário pela metade só vira erro ao sair do campo, e o atalho o substitui', () => {
    render(<StartTimeField />);
    const input = screen.getByLabelText('Início');
    fireEvent.change(input, { target: { value: '08' } });
    expect(screen.queryByText('Horário inválido')).not.toBeInTheDocument();
    fireEvent.blur(input);
    expect(screen.getByText('Horário inválido')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Atalho' }));
    expect(input).toHaveValue('10:00');
    expect(screen.queryByText('Horário inválido')).not.toBeInTheDocument();
  });
});
