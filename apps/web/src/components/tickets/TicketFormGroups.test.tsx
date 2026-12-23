import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TicketForm } from './TicketForm';

function renderTicket() {
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  });
  client.setQueryData(
    ['organizations', { active: true }],
    [{ id: 'client', name: 'Empresa Exemplo' }],
  );
  client.setQueryData(
    ['users'],
    [{ id: 'user', name: 'Ana Lima', organizationId: 'client' }],
  );
  client.setQueryData(['service-desks'], [{ id: 'desk', name: 'Suporte' }]);
  const onSubmit = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <TicketForm onSubmit={onSubmit} />
    </QueryClientProvider>,
  );
  return onSubmit;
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

it('permite enviar depois de limpar Cliente e Solicitante', async () => {
  const user = userEvent.setup();
  const onSubmit = renderTicket();
  for (const [placeholder, option] of [
    ['Buscar cliente...', 'Empresa Exemplo'],
    ['Buscar usuário...', 'Ana Lima'],
  ]) {
    await user.click(screen.getByPlaceholderText(placeholder));
    await user.click(screen.getByRole('option', { name: option }));
  }
  const people = within(screen.getByRole('group', { name: 'Quem solicita' }));
  for (const clear of people.getAllByTitle('Limpar seleção'))
    await user.click(clear);
  await user.type(screen.getByLabelText(/Título/), 'Exemplo');
  await user.selectOptions(
    screen.getByLabelText(/^Mesa/i, { selector: 'select' }),
    'desk',
  );
  const editor = screen
    .getByTestId('ticket-description')
    .querySelector<HTMLElement>('[contenteditable=true]')!;
  editor.innerHTML = '<p>Detalhes do problema.</p>';
  editor.dispatchEvent(new Event('input', { bubbles: true }));
  await user.click(screen.getByRole('button', { name: 'Abrir chamado' }));
  expect(people.queryAllByRole('alert')).toHaveLength(0);
  expect(onSubmit).toHaveBeenCalledTimes(1);
});

it('identifica o editor pelo rótulo visível', () => {
  renderTicket();
  const editor = screen
    .getByTestId('ticket-description')
    .querySelector('[contenteditable=true]');
  expect(editor).toHaveAccessibleName('Descrição Detalhada');
});

it('oferece um seletor de arquivo acessível com instrução legível', () => {
  renderTicket();
  const upload = within(screen.getByTestId('ticket-attachments'));
  expect(upload.getByText(/Formatos aceitos/)).toHaveTextContent(
    'image/*, .pdf, .doc, .docx',
  );
  expect(upload.getByText(/Formatos aceitos/)).toHaveClass('text-gray-600');
  const file = upload.getByLabelText(/anexo|arquivo/i, { selector: 'input' });
  expect(file).not.toHaveClass('hidden');
});
