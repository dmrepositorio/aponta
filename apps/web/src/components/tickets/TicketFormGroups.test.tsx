import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TicketForm } from './TicketForm';

function renderTicket() {
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <TicketForm onSubmit={vi.fn()} />
    </QueryClientProvider>,
  );
}

function group(name: string) {
  const fieldset = screen.getByRole('group', { name });
  expect(fieldset.tagName).toBe('FIELDSET');
  expect(within(fieldset).getByText(name)).toBeVisible();
  return within(fieldset);
}

it('identifica as pessoas e o atendimento em grupos distintos', () => {
  renderTicket();
  const people = group('Quem solicita');
  expect(people.getByText('Cliente')).toBeVisible();
  expect(people.getByText('Solicitante')).toBeVisible();
  const routing = group('Atendimento');
  expect(routing.getByText('Mesa')).toBeVisible();
  expect(routing.getByText('Prioridade')).toBeVisible();
});

it('mantém o anexo perto do conteúdo e separa os vínculos opcionais', () => {
  renderTicket();
  const details = group('Detalhes do chamado');
  expect(details.getByLabelText(/Título/)).toBeVisible();
  expect(details.getByTestId('ticket-description')).toBeVisible();
  expect(details.getByTestId('ticket-attachments')).toBeVisible();
  const links = group('Vínculos opcionais');
  expect(links.getByText(/Ticket Pai/)).toBeVisible();
  expect(links.getByText('Seguidores')).toBeVisible();
});

it('percorre os dois campos de pessoas antes da mesa pelo teclado', async () => {
  const user = userEvent.setup();
  renderTicket();
  await user.tab();
  expect(screen.getByPlaceholderText('Buscar cliente...')).toHaveFocus();
  await user.tab();
  expect(screen.getByPlaceholderText('Buscar usuário...')).toHaveFocus();
  await user.tab();
  expect(screen.getByPlaceholderText('Buscar mesa...')).toHaveFocus();
});
