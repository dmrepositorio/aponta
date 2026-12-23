import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TicketForm } from './TicketForm';

function renderActions() {
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  });
  const onDirtyChange = vi.fn();
  const onSubmit = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <TicketForm onSubmit={onSubmit} onDirtyChange={onDirtyChange} />
    </QueryClientProvider>,
  );
  const toggle = screen.getByRole('button', { name: 'Agendar Ticket' });
  return { user: userEvent.setup(), toggle, onSubmit, onDirtyChange };
}

it('anuncia a expansão e inclui o calendário antes das ações de envio na ordem de Tab', async () => {
  const { user, toggle, onSubmit } = renderActions();
  expect(toggle).toHaveAttribute('aria-expanded', 'false');
  expect(toggle).not.toHaveAttribute('aria-controls');
  toggle.focus();
  await user.keyboard('{Enter}');
  const date = screen.getByLabelText('Data para Agendamento');
  expect(toggle).toHaveAccessibleName('Cancelar Agendamento');
  expect(toggle).toHaveAttribute('aria-expanded', 'true');
  expect(toggle).toHaveAttribute('aria-controls', date.id);
  await user.tab();
  expect(
    screen.getByRole('button', { name: 'Abrir calendário' }),
  ).toHaveFocus();
  await user.tab();
  expect(date).toHaveFocus();
  await user.tab();
  expect(
    screen.getByRole('button', { name: 'Salvar e criar novo' }),
  ).toHaveFocus();
  expect(onSubmit).not.toHaveBeenCalled();
});

it('descarta a data cancelada e restaura o estado inicial sem alterações', async () => {
  const { user, toggle, onDirtyChange } = renderActions();
  await user.click(toggle);
  const date = screen.getByLabelText('Data para Agendamento');
  fireEvent.change(date, { target: { value: '2030-09-18' } });
  expect(date).toHaveValue('2030-09-18');
  expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  await user.click(toggle);
  expect(toggle).toHaveFocus();
  expect(date).not.toBeInTheDocument();
  await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
  expect(toggle).not.toHaveAttribute('aria-controls');
  await user.click(toggle);
  expect(screen.getByLabelText('Data para Agendamento')).toHaveValue('');
});

it('empilha as ações no celular e mantém o cartão e a quebra de linha em telas maiores', () => {
  renderActions();
  const submit = screen.getByRole('button', { name: 'Abrir chamado' });
  expect(submit.parentElement).toHaveClass(
    'flex-col',
    'sm:flex-row',
    'sm:flex-wrap',
  );
  expect(submit.closest('form')).toHaveClass(
    'w-full',
    'rounded-card',
    'shadow-card',
    'gap-6',
  );
});
