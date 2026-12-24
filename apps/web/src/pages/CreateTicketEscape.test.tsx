import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { CreateTicketPage } from './CreateTicketPage';

vi.mock('../lib/api', () => ({ api: { get: vi.fn(), post: vi.fn() } }));

async function openBlankTicket() {
  const user = userEvent.setup();
  const catalog = [
    { id: 'hardware', name: 'Hardware', description: null, items: [] },
  ];
  vi.mocked(api.get).mockImplementation(async (url) => ({
    data: url === '/catalog' ? catalog : [],
  }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <CreateTicketPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  const blank = /meu problema não está catalogado/i;
  await user.click(await screen.findByRole('button', { name: blank }));
  const title = await screen.findByLabelText(/título \(assunto\)/i);
  return { user, title, blank };
}

it('#898: Esc imediatamente após digitar não descarta o título antes da atualização do formulário', async () => {
  const { title } = await openBlankTicket();
  title.focus();
  act(() => {
    fireEvent.input(title, { target: { value: 'A' } });
    fireEvent.keyDown(title, { key: 'Escape' });
  });
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(title).toHaveValue('A');
});

it('#898: Esc com foco no título preserva o rascunho até o descarte explícito', async () => {
  const { user, title, blank } = await openBlankTicket();
  const draft = 'Falha na impressão';
  await user.type(title, draft);
  expect(title).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(title).toHaveValue(draft);
  const resume = await screen.findByRole('button', {
    name: 'Continuar editando',
  });
  expect(resume).toHaveFocus();
  await user.click(resume);
  expect(title).toHaveFocus();
  expect(title).toHaveValue(draft);

  await user.keyboard('{Escape}');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(title).toHaveFocus();
  expect(title).toHaveValue(draft);

  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Descartar' }));
  expect(
    await screen.findByRole('button', { name: blank }),
  ).toBeInTheDocument();
  expect(title).not.toBeInTheDocument();
  expect(api.post).not.toHaveBeenCalled();
});

it('#898: título vazio e formulário intacto voltam ao catálogo sem confirmação', async () => {
  const { user, title, blank } = await openBlankTicket();
  await user.click(title);
  await user.keyboard('{Escape}');
  expect(
    await screen.findByRole('button', { name: blank }),
  ).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
});
