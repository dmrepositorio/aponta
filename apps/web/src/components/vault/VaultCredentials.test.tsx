import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState, useRef, type ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useRevealCredential, useVaultCredentials } from '../../hooks/useVault';
import { useVaultSecretReveal } from './useVaultSecretReveal';
import { VaultCopyButton } from './VaultCopyButton';
import { VaultFeedbackArea } from './VaultFeedbackArea';
import { VaultCredentialsToolbar } from './VaultCredentialsToolbar';

vi.mock('../../lib/api', () => ({ api: { post: vi.fn(), get: vi.fn() } }));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function wrapper({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient());
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function prepareCopy() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  const hook = renderHook(
    () =>
      useVaultSecretReveal({
        searchTimer: useRef<ReturnType<typeof setTimeout> | undefined>(
          undefined,
        ),
        revealMutation: useRevealCredential(),
      }),
    { wrapper },
  );
  return { ...hook, writeText };
}

it.each(['troca', 'saída'])(
  'não copia uma resposta que chegou após %s de contexto',
  async (change) => {
    const { result, unmount, writeText } = prepareCopy();
    const response = deferred<{ data: { value: string } }>();
    vi.mocked(api.post).mockImplementationOnce(() => response.promise);
    const copy = result.current.handleCopy('demo', 'password');
    await waitFor(() => expect(api.post).toHaveBeenCalledOnce());
    if (change === 'saída') unmount();
    else act(() => result.current.hideAllFields());
    await act(async () => {
      response.resolve({ data: { value: 'exemplo' } });
      await copy;
    });
    expect(writeText).not.toHaveBeenCalled();
    expect(result.current.feedback).toBeNull();
  },
);

it('não confirma uma cópia anterior no novo contexto', async () => {
  const { result, writeText } = prepareCopy();
  const writing = deferred<void>();
  vi.mocked(api.post).mockResolvedValueOnce({ data: { value: 'exemplo' } });
  writeText.mockReturnValueOnce(writing.promise);
  const copy = result.current.handleCopy('demo', 'username');
  await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
  act(() => result.current.hideAllFields());
  await act(async () => {
    writing.resolve();
    await copy;
  });
  expect(result.current.copiedKey).toBeNull();
  expect(result.current.feedback).toBeNull();
});

function deferred<T>() {
  let reject!: (reason: Error) => void;
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete, fail) => {
    reject = fail;
    resolve = complete;
  });
  return { promise, resolve, reject };
}

it('nomeia a busca pelo campo pesquisado e mantém a barra somente leitura', () => {
  vi.mocked(api.get).mockResolvedValueOnce({ data: { data: [] } });
  function ReadOnlyToolbar() {
    return (
      <VaultCredentialsToolbar
        searchInput=""
        handleSearch={vi.fn()}
        canEdit={false}
        selectedFolder={undefined}
        openFolderModal={vi.fn()}
        askDelete={vi.fn()}
        meta={undefined}
        credentialsQuery={useVaultCredentials({})}
        openCredentialModal={vi.fn()}
      />
    );
  }
  render(<ReadOnlyToolbar />, { wrapper });
  expect(
    screen.getByRole('searchbox', { name: 'Buscar senha por nome' }),
  ).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Nova senha' })).toBeNull();
});

it('descarta a mensagem de falha de uma cópia de URL da pasta anterior', async () => {
  const { result, writeText } = prepareCopy();
  const writing = deferred<void>();
  writeText.mockReturnValueOnce(writing.promise);
  const copy = result.current.handleCopyUrl('demo', 'https://example.org');
  act(() => result.current.hideAllFields());
  await act(async () => {
    writing.reject(new Error('denied'));
    await copy;
  });
  expect(result.current.feedback).toBeNull();
});

it('confirma no botão sem depender de hover e sem deslocar a lista', () => {
  const props = {
    title: 'Copiar senha',
    label: 'Copiar senha de Exemplo',
    onClick: vi.fn(),
  };
  const view = render(<VaultCopyButton {...props} copied={false} />);
  const button = screen.getByRole('button');
  button.focus();
  expect(screen.queryByRole('tooltip')).toBeNull();
  view.rerender(<VaultCopyButton {...props} copied />);
  expect(screen.getByRole('tooltip')).toHaveTextContent('Copiado');
  expect(button).toHaveFocus();
  view.rerender(<VaultCopyButton {...props} copied={false} />);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('mantém apenas o anúncio acessível de sucesso e deixa os erros visíveis', () => {
  const props = { announcement: '', showFeedback: vi.fn() };
  const view = render(
    <VaultFeedbackArea
      {...props}
      feedback={{ kind: 'success', text: 'Senha copiada' }}
    />,
  );
  expect(screen.getByText('Senha copiada')).toHaveClass('sr-only');
  view.rerender(
    <VaultFeedbackArea
      {...props}
      feedback={{ kind: 'error', text: 'Falha ao copiar' }}
    />,
  );
  expect(screen.getByText('Falha ao copiar')).toBeVisible();
});

it('descarta a confirmação ao trocar de contexto', async () => {
  const { result } = prepareCopy();
  await act(async () =>
    result.current.handleCopyUrl('demo', 'https://example.org'),
  );
  expect(result.current.copiedKey).toBe('demo:url');
  act(() => result.current.hideAllFields());
  expect(result.current.copiedKey).toBeNull();
  expect(result.current.feedback).toBeNull();
});
