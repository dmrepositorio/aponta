import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { KnowledgePage } from './KnowledgePage';

vi.mock('../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const folders = [
  {
    id: 'folder-1',
    name: 'Suporte',
    description: 'Artigos de suporte',
    icon: '🛟',
    _count: { articles: 2 },
  },
];

const articles = [
  {
    id: 'article-1',
    title: 'Como abrir um chamado',
    content: 'Clique em Novo Chamado...',
    visibility: 'PUBLIC',
    tags: ['senha', 'ajuda'],
    author: { id: 'u-1', name: 'Fulano' },
    updatedAt: '2026-01-10T10:00:00.000Z',
    attachments: [
      {
        id: 'att-1',
        originalName: 'manual.pdf',
        mimeType: 'application/pdf',
        fileUrl: '/uploads/manual.pdf',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
  },
  {
    id: 'article-2',
    title: 'Artigo interno',
    content: 'Segredo de suporte',
    visibility: 'PRIVATE',
    tags: ['interno'],
    author: { id: 'u-2', name: 'Ciclana' },
    updatedAt: '2026-02-20T10:00:00.000Z',
    attachments: [],
  },
];

// DMTE-88 (Stage 2): fonte do diálogo "Compartilhar" (grupos de atendentes
// por cliente) e do multi-select "Catálogo de serviços".
const organizations = [
  {
    id: 'org-1',
    name: 'Cliente A',
    agentGroups: [{ id: 'group-1', name: 'Suporte N1', active: true }],
  },
  {
    id: 'org-2',
    name: 'Cliente B',
    agentGroups: [],
  },
];

const catalogItems = [{ id: 'cat-1', name: 'Treinamento', description: null }];

function mockApiGet() {
  vi.mocked(api.get).mockImplementation((url: string) => {
    // #556 Lote 4c: KnowledgePage agora chama /auth/me via useHasPermission.
    // isAdmin é derivado do role do authStore no momento da chamada (flag OFF = retrocompatível).
    if (url === '/auth/me') {
      const role = useAuthStore.getState().user?.role;
      return Promise.resolve({
        data: {
          id: 'u-1',
          isAdmin: role === 'ADMIN',
          isRbacPermissionOnly: false,
          permissions: role === 'ADMIN' ? ['MANAGE_KNOWLEDGE_BASE'] : [],
          canViewTicketValues: false,
          canEditWorklogStartTime: false,
          canReleaseWorklogWithoutSchedule: false,
          canReleaseWorklogs: false,
          canDeleteTickets: false,
        },
      });
    }
    if (url.startsWith('/knowledge-folders')) {
      return Promise.resolve({ data: folders });
    }
    if (url.startsWith('/articles')) {
      return Promise.resolve({ data: articles });
    }
    if (url.startsWith('/organizations')) {
      return Promise.resolve({ data: organizations });
    }
    if (url.startsWith('/service-catalog-items')) {
      return Promise.resolve({ data: catalogItems });
    }
    return Promise.reject(new Error(`Unexpected GET ${url}`));
  });
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/knowledge']}>
        <Routes>
          <Route path="/knowledge" element={<KnowledgePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function loginAs(role: 'ADMIN' | 'AGENT' | 'CLIENT' | 'anonymous') {
  if (role === 'anonymous') {
    useAuthStore.setState({ token: null, user: null });
    return;
  }
  useAuthStore.setState({
    token: 'fake-token',
    user: { sub: 'u-1', email: 'user@aponta.com', role },
  });
}

/** Navigates past the folders grid into the article list of "Suporte". */
async function openSupportFolder(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => {
    expect(screen.getByText('Suporte')).toBeInTheDocument();
  });
  await user.click(screen.getByText('Suporte'));
  await waitFor(() => {
    expect(screen.getByText('Como abrir um chamado')).toBeInTheDocument();
  });
}

describe('KnowledgePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet();
    useAuthStore.setState({ token: null, user: null });
    window.scrollTo = vi.fn();
    window.confirm = vi.fn(() => true);
  });

  it('shows the folders grid first, not the article list', async () => {
    loginAs('anonymous');
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Suporte')).toBeInTheDocument();
    });

    expect(screen.queryByText('Como abrir um chamado')).not.toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/knowledge-folders');
  });

  it('opens a folder and lists only its articles, filtered by folderId', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(api.get).toHaveBeenCalledWith('/articles?folderId=folder-1');
  });

  it('shows a breadcrumb back to the folders grid once inside a folder', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(screen.getByText('Pastas')).toBeInTheDocument();
    expect(screen.getByText('Suporte')).toBeInTheDocument();

    await user.click(screen.getByText('Pastas'));

    await waitFor(() => {
      expect(
        screen.queryByText('Como abrir um chamado'),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText('Suporte')).toBeInTheDocument();
  });

  it('does not show the new-article form or edit/delete buttons to a CLIENT', async () => {
    loginAs('CLIENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(
      screen.queryByRole('button', { name: /\+ novo artigo/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /editar/i }),
    ).not.toBeInTheDocument();
  });

  it('shows the Interno badge only for a PRIVATE article (visibility-based, not the old isPublic)', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(screen.getAllByText('Interno')).toHaveLength(1);
  });

  it('defaults a new article to "Público" and hides the Compartilhar button', async () => {
    loginAs('AGENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));

    expect(
      screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
    ).toHaveValue('PUBLIC');
    expect(
      screen.queryByRole('button', { name: /compartilhar/i }),
    ).not.toBeInTheDocument();
  });

  it('shows the Compartilhar button once "Privado" is selected, and opens the sharing dialog', async () => {
    loginAs('AGENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));
    fireEvent.change(
      screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
      { target: { value: 'PRIVATE' } },
    );

    await user.click(screen.getByRole('button', { name: /compartilhar/i }));

    await waitFor(() => {
      expect(screen.getByText('Compartilhar artigo')).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/grupos de atendentes/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^clientes$/i)).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: /adicionar novos clientes automaticamente/i,
      }),
    ).toBeInTheDocument();
  });

  it('shows the new-article form to an AGENT and creates a PUBLIC article inside the open folder', async () => {
    loginAs('AGENT');
    vi.mocked(api.post).mockResolvedValue({
      data: { id: 'article-3', title: 'Novo artigo' },
    });
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));
    await user.type(screen.getByLabelText(/título/i), 'Novo artigo interno');

    // EzRichText renders a Tiptap contenteditable surface, not a labelled
    // native textarea — jsdom also can't simulate real keystrokes inside it
    // (see EzRichText.test.tsx's file-level note), so we set its HTML
    // directly and dispatch the input event Tiptap listens for, same
    // pattern as TicketForm.test.tsx.
    const editable = screen
      .getByTestId('article-content-editor')
      .querySelector('[contenteditable="true"]') as HTMLElement;
    editable.innerHTML = '<p>Conteúdo do artigo</p>';
    editable.dispatchEvent(new Event('input', { bubbles: true }));

    await user.type(
      screen.getByRole('combobox', { name: 'Tags' }),
      'tag1{Enter}tag2{Enter}',
    );

    await user.click(screen.getByRole('button', { name: /salvar/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/articles', {
        title: 'Novo artigo interno',
        content: '<p>Conteúdo do artigo</p>',
        visibility: 'PUBLIC',
        tags: ['tag1', 'tag2'],
        agentGroupIds: [],
        organizationIds: [],
        autoShareWithNewOrganizations: false,
        serviceCatalogItemIds: [],
        folderId: 'folder-1',
      });
    });
  }, 20000);

  it('selects an agent group and a client in the share dialog, and sends them (plus auto-share) in the create payload', async () => {
    loginAs('AGENT');
    vi.mocked(api.post).mockResolvedValue({ data: { id: 'article-3' } });
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));
    await user.type(screen.getByLabelText(/título/i), 'Artigo privado');

    // EzRichText renders a Tiptap contenteditable surface, not a labelled
    // native textarea — see the "creates a PUBLIC article" test above for
    // why this sets innerHTML directly instead of using user.type().
    const editable = screen
      .getByTestId('article-content-editor')
      .querySelector('[contenteditable="true"]') as HTMLElement;
    editable.innerHTML = '<p>Conteúdo restrito</p>';
    editable.dispatchEvent(new Event('input', { bubbles: true }));

    fireEvent.change(
      screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
      { target: { value: 'PRIVATE' } },
    );
    await user.click(screen.getByRole('button', { name: /compartilhar/i }));

    await waitFor(() => {
      expect(screen.getByText('Compartilhar artigo')).toBeInTheDocument();
    });

    await user.click(screen.getByLabelText(/grupos de atendentes/i));
    await waitFor(() => {
      expect(screen.getByText('Cliente A / Suporte N1')).toBeInTheDocument();
    });
    await user.click(screen.getByText('Cliente A / Suporte N1'));

    await user.click(screen.getByLabelText(/^clientes$/i));
    await waitFor(() => {
      expect(screen.getByText('Cliente B')).toBeInTheDocument();
    });
    await user.click(screen.getByText('Cliente B'));

    await user.click(
      screen.getByRole('checkbox', {
        name: /adicionar novos clientes automaticamente/i,
      }),
    );

    await user.click(screen.getByRole('button', { name: /concluído/i }));
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/articles', {
        title: 'Artigo privado',
        content: '<p>Conteúdo restrito</p>',
        visibility: 'PRIVATE',
        tags: [],
        agentGroupIds: ['group-1'],
        organizationIds: ['org-2'],
        autoShareWithNewOrganizations: true,
        serviceCatalogItemIds: [],
        folderId: 'folder-1',
      });
    });
  }, 20000);

  it('allows an AGENT to update an existing article, pre-populating the access type and sharing lists', async () => {
    loginAs('AGENT');
    vi.mocked(api.patch).mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    // click raw Edit, since there are two we target the first one
    const editBtns = screen.getAllByRole('button', { name: /editar/i });
    await user.click(editBtns[0]);

    // form must be prepopulated
    expect(screen.getByLabelText(/título/i)).toHaveValue(
      'Como abrir um chamado',
    );
    const tagsField = screen.getByRole('combobox', { name: 'Tags' });
    expect(tagsField).toHaveValue('');
    const chips = tagsField.closest('div.flex-wrap') as HTMLElement;
    expect(within(chips).getByText('senha')).toBeInTheDocument();
    expect(within(chips).getByText('ajuda')).toBeInTheDocument();
    expect(
      screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
    ).toHaveValue('PUBLIC');

    // edit title
    await user.clear(screen.getByLabelText(/título/i));
    await user.type(screen.getByLabelText(/título/i), 'Título modificado');

    await user.click(screen.getByRole('button', { name: /atualizar/i }));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith('/articles/article-1', {
        title: 'Título modificado',
        content: 'Clique em Novo Chamado...',
        visibility: 'PUBLIC',
        tags: ['senha', 'ajuda'],
        agentGroupIds: [],
        organizationIds: [],
        autoShareWithNewOrganizations: false,
        serviceCatalogItemIds: [],
      });
    });
  });

  it('allows filtering by search keyword and tag inside a folder', async () => {
    loginAs('CLIENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    // type in search bar
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'senha' },
    });

    await waitFor(() => {
      const calls = vi.mocked(api.get).mock.calls;
      expect(
        calls.some(
          (call) => call[0] === '/articles?search=senha&folderId=folder-1',
        ),
      ).toBe(true);
    });

    await waitFor(() => {
      expect(screen.getByTitle('Filtrar por senha')).toBeInTheDocument();
    });

    const tagButton = screen.getByTitle('Filtrar por senha');
    await user.click(tagButton);

    await waitFor(() => {
      const calls = vi.mocked(api.get).mock.calls;
      expect(
        calls.some(
          (call) =>
            call[0] === '/articles?search=senha&tags=senha&folderId=folder-1',
        ),
      ).toBe(true);
    });
  });

  it('allows selecting more than one tag at once (OR filter)', async () => {
    loginAs('CLIENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    await user.click(screen.getByTitle('Filtrar por senha'));
    await user.click(screen.getByTitle('Filtrar por ajuda'));

    await waitFor(() => {
      const calls = vi.mocked(api.get).mock.calls;
      expect(
        calls.some(
          (call) =>
            call[0] === '/articles?tags=senha%2Cajuda&folderId=folder-1',
        ),
      ).toBe(true);
    });

    // removing one of the active tag chips drops it from the filter
    await user.click(screen.getByLabelText('Remover filtro de tag senha'));

    await waitFor(() => {
      const calls = vi.mocked(api.get).mock.calls;
      expect(
        calls.some(
          (call) => call[0] === '/articles?tags=ajuda&folderId=folder-1',
        ),
      ).toBe(true);
    });
  });

  it('shows the author and last-updated date on each article', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(screen.getByText(/Por Fulano/)).toBeInTheDocument();
    expect(screen.getByText(/Por Ciclana/)).toBeInTheDocument();
  });

  it('sends the chosen sort order to the API', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    fireEvent.change(
      screen.getByLabelText('Ordenar por', { selector: 'select' }),
      { target: { value: 'title_asc' } },
    );

    await waitFor(() => {
      const calls = vi.mocked(api.get).mock.calls;
      expect(
        calls.some(
          (call) => call[0] === '/articles?sort=title_asc&folderId=folder-1',
        ),
      ).toBe(true);
    });
  });

  it('toggles between list and grid view modes', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(screen.getByTestId('knowledge-articles')).toHaveAttribute(
      'data-view-mode',
      'list',
    );

    await user.click(screen.getByLabelText('Exibir em grade'));
    expect(screen.getByTestId('knowledge-articles')).toHaveAttribute(
      'data-view-mode',
      'grid',
    );

    await user.click(screen.getByLabelText('Exibir em lista'));
    expect(screen.getByTestId('knowledge-articles')).toHaveAttribute(
      'data-view-mode',
      'list',
    );
  });

  it('paginates articles beyond the first page', async () => {
    const manyArticles = Array.from({ length: 12 }, (_, i) => ({
      id: `extra-${i}`,
      title: `Artigo ${i}`,
      content: 'Conteúdo',
      visibility: 'PUBLIC',
      tags: [],
      author: { id: 'u-1', name: 'Fulano' },
      updatedAt: '2026-01-01T00:00:00.000Z',
    }));
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/knowledge-folders')) {
        return Promise.resolve({ data: folders });
      }
      if (url.startsWith('/articles')) {
        return Promise.resolve({ data: manyArticles });
      }
      if (url.startsWith('/organizations')) {
        return Promise.resolve({ data: organizations });
      }
      if (url.startsWith('/service-catalog-items')) {
        return Promise.resolve({ data: catalogItems });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Suporte')).toBeInTheDocument();
    });
    await user.click(screen.getByText('Suporte'));

    await waitFor(() => {
      expect(screen.getByText('Artigo 0')).toBeInTheDocument();
    });

    expect(screen.queryByText('Artigo 11')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Página 1' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    await user.click(screen.getByRole('button', { name: 'Próxima página' }));

    expect(screen.getByText('Artigo 11')).toBeInTheDocument();
    expect(screen.queryByText('Artigo 0')).not.toBeInTheDocument();
  });

  it('allows deleting an article', async () => {
    loginAs('ADMIN');
    vi.mocked(api.delete).mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    const deleteBtns = screen.getAllByRole('button', { name: /excluir/i });
    await user.click(deleteBtns[0]);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Excluir artigo')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Excluir o artigo "Como abrir um chamado"?'),
    ).toBeInTheDocument();
    expect(api.delete).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith('/articles/article-1');
    });
    expect(window.confirm).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('renders article content as real HTML, not escaped text', async () => {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/knowledge-folders'))
        return Promise.resolve({ data: folders });
      if (url.startsWith('/articles')) {
        return Promise.resolve({
          data: [
            {
              id: 'article-html',
              title: 'Artigo com HTML',
              content: '<p>Veja o <strong>passo a passo</strong> abaixo.</p>',
              visibility: 'PUBLIC',
              tags: [],
              attachments: [],
            },
          ],
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Suporte')).toBeInTheDocument();
    });
    await user.click(screen.getByText('Suporte'));
    await waitFor(() => {
      expect(screen.getByText('Artigo com HTML')).toBeInTheDocument();
    });

    await user.click(
      screen.getByRole('button', { name: /ler artigo completo/i }),
    );

    const strong = screen.getByText('passo a passo');
    expect(strong.tagName).toBe('STRONG');
    // The sanitized markup renders as actual DOM nodes, not literal text.
    expect(screen.queryByText(/<strong>/)).not.toBeInTheDocument();
  });

  it('shows the attachment count only for articles that have attachments, and the links once expanded', async () => {
    loginAs('anonymous');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(screen.getByText('1 anexo')).toBeInTheDocument();
    expect(screen.queryByText(/Anexos \(/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /manual\.pdf/i }),
    ).not.toBeInTheDocument();

    const card = screen
      .getByRole('heading', { name: 'Como abrir um chamado' })
      .closest('article')!;
    await user.click(
      within(card).getByRole('button', { name: /ler artigo completo/i }),
    );

    expect(
      within(card).getByRole('link', { name: /manual\.pdf/i }),
    ).toHaveAttribute('href', '/uploads/manual.pdf');
  });

  it('never shows attachment upload controls to a CLIENT, not even when the card is expanded', async () => {
    loginAs('CLIENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);
    for (const toggle of screen.getAllByRole('button', {
      name: /ler artigo completo/i,
    })) {
      await user.click(toggle);
    }

    expect(screen.queryAllByText('Selecionar arquivo')).toHaveLength(0);
    expect(
      screen.queryByRole('button', { name: /remover/i }),
    ).not.toBeInTheDocument();
  });

  it('keeps upload and remove out of the cards and manages attachments inside the edit form', async () => {
    loginAs('AGENT');
    vi.mocked(api.delete).mockResolvedValue({ data: {} });
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    expect(screen.queryAllByText('Selecionar arquivo')).toHaveLength(0);
    for (const toggle of screen.getAllByRole('button', {
      name: /ler artigo completo/i,
    })) {
      await user.click(toggle);
    }
    expect(screen.queryAllByText('Selecionar arquivo')).toHaveLength(0);
    expect(
      screen.queryByRole('button', { name: /remover/i }),
    ).not.toBeInTheDocument();

    const card = screen
      .getByRole('heading', { name: 'Como abrir um chamado' })
      .closest('article')!;
    await user.click(within(card).getByRole('button', { name: /editar/i }));

    expect(screen.getAllByText('Selecionar arquivo')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Remover' }));

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith(
        '/articles/article-1/attachments/att-1',
      );
    });
  });

  it('shows no attachment manager in the new-article form', async () => {
    loginAs('AGENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);
    await user.click(screen.getByRole('button', { name: '+ Novo artigo' }));

    expect(screen.getByLabelText(/título/i)).toBeInTheDocument();
    expect(screen.queryByText('Selecionar arquivo')).not.toBeInTheDocument();
  });

  it('loads the edit form with EzRichText pre-filled with the existing article content', async () => {
    loginAs('AGENT');
    const user = userEvent.setup();
    renderPage();

    await openSupportFolder(user);

    const editBtns = screen.getAllByRole('button', { name: /editar/i });
    await user.click(editBtns[0]);

    const editable = screen
      .getByTestId('article-content-editor')
      .querySelector('[contenteditable="true"]') as HTMLElement;
    expect(editable).toBeTruthy();
    await waitFor(() => {
      expect(editable).toHaveTextContent('Clique em Novo Chamado...');
    });
  });

  // DMTE-537: o `return` antecipado por `isLoading` trocava a página inteira
  // pelo spinner a cada nova queryKey, desmontando o campo de busca no meio da
  // digitação. Estes casos usam uma API lenta (o mock imediato dos demais
  // testes esconde o defeito).
  describe('with a slow articles API', () => {
    function mockSlowArticles() {
      vi.mocked(api.get).mockImplementation((url: string) => {
        if (url.startsWith('/articles')) {
          return new Promise((resolve) =>
            setTimeout(() => resolve({ data: articles }), 150),
          );
        }
        if (url.startsWith('/knowledge-folders')) {
          return Promise.resolve({ data: folders });
        }
        return Promise.resolve({ data: [] });
      });
    }

    it('keeps the search field mounted, with its text and focus, while typing against a slow API', async () => {
      loginAs('CLIENT');
      const user = userEvent.setup({ delay: 20 });
      renderPage();
      await openSupportFolder(user);
      mockSlowArticles();

      const searchBox = screen.getByRole('searchbox');
      await user.click(searchBox);
      await user.type(searchBox, 'senha');

      expect(screen.queryByRole('searchbox')).toBe(searchBox);
      expect(searchBox).toHaveValue('senha');
      expect(searchBox).toHaveFocus();
    });

    it('keeps the header and shows the loading state only in the list area while a folder opens', async () => {
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderPage();
      await waitFor(() => {
        expect(screen.getByText('Suporte')).toBeInTheDocument();
      });
      mockSlowArticles();
      await user.click(screen.getByText('Suporte'));

      expect(
        await screen.findByText('Carregando artigos...'),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('heading', { name: 'Base de Conhecimento (FAQ)' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('searchbox')).toBeInTheDocument();
      expect(
        screen.queryByLabelText('Ordenar por', { selector: 'select' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Como abrir um chamado'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('Nenhum artigo encontrado para a busca atual.'),
      ).not.toBeInTheDocument();

      expect(
        await screen.findByText('Como abrir um chamado'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Carregando artigos...'),
      ).not.toBeInTheDocument();
    });

    it('sends the full typed search to the API and lists the result of that query', async () => {
      loginAs('CLIENT');
      const user = userEvent.setup({ delay: 20 });
      renderPage();
      await openSupportFolder(user);
      mockSlowArticles();

      await user.type(screen.getByRole('searchbox'), 'senha');

      await waitFor(() => {
        const urls = vi.mocked(api.get).mock.calls.map((call) => call[0]);
        expect(urls).toContain('/articles?search=senha&folderId=folder-1');
      });
      expect(
        await screen.findByText('Como abrir um chamado'),
      ).toBeInTheDocument();
      expect(screen.getByRole('searchbox')).toHaveValue('senha');
    });
  });

  // DMTE-534: card resumido, expansão, cabeçalho e estados vazios.
  describe('article card, header and empty states', () => {
    function mockArticles(
      list: unknown[] | ((url: string) => unknown[] | Promise<never>),
    ) {
      vi.mocked(api.get).mockImplementation((url: string) => {
        // #556 Lote 4c: inclui /auth/me para que useHasPermission funcione.
        if (url === '/auth/me') {
          const role = useAuthStore.getState().user?.role;
          return Promise.resolve({
            data: {
              id: 'u-1',
              isAdmin: role === 'ADMIN',
              isRbacPermissionOnly: false,
              permissions: role === 'ADMIN' ? ['MANAGE_KNOWLEDGE_BASE'] : [],
              canViewTicketValues: false,
              canEditWorklogStartTime: false,
              canReleaseWorklogWithoutSchedule: false,
              canReleaseWorklogs: false,
              canDeleteTickets: false,
            },
          });
        }
        if (url.startsWith('/knowledge-folders'))
          return Promise.resolve({ data: folders });
        if (url.startsWith('/articles')) {
          const result = typeof list === 'function' ? list(url) : list;
          return result instanceof Promise
            ? result
            : Promise.resolve({ data: result });
        }
        if (
          url.startsWith('/organizations') ||
          url.startsWith('/service-catalog-items')
        ) {
          return Promise.resolve({ data: [] });
        }
        return Promise.reject(new Error(`Unexpected GET ${url}`));
      });
    }

    const richArticle = {
      id: 'article-rich',
      title: 'Artigo rico',
      content:
        '<h2>Passo a passo</h2><p>Primeiro passo</p><ol><li>um</li><li>dois</li></ol>',
      visibility: 'PUBLIC',
      tags: ['t1', 't2', 't3', 't4', 't5', 't6', 't7'],
      author: { id: 'u-1', name: 'Fulano' },
      updatedAt: '2026-01-10T10:00:00.000Z',
      attachments: [],
    };

    function cardOf(title: string) {
      return screen.getByRole('heading', { name: title }).closest('article')!;
    }

    it('collapses the card to title, meta, a plain-text excerpt, five tags and the attachment count', async () => {
      mockArticles([richArticle, articles[0]]);
      loginAs('AGENT');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder(user);

      const card = cardOf('Artigo rico');
      expect(
        within(card).getByText('Passo a passo Primeiro passo um dois'),
      ).toBeInTheDocument();
      expect(card.querySelector('.article-content')).toBeNull();
      expect(within(card).queryByRole('listitem')).not.toBeInTheDocument();
      for (const tag of ['#t1', '#t2', '#t3', '#t4', '#t5']) {
        expect(within(card).getByText(tag)).toBeInTheDocument();
      }
      expect(within(card).queryByText('#t6')).not.toBeInTheDocument();
      expect(within(card).getByText('+2')).toBeInTheDocument();
      expect(within(card).queryByText(/anexo/i)).not.toBeInTheDocument();
      expect(within(card).queryByText(/Anexos \(/)).not.toBeInTheDocument();

      expect(
        within(cardOf('Como abrir um chamado')).getByText('1 anexo'),
      ).toBeInTheDocument();
    });

    it('expands and collapses the card, revealing the full body, every tag and the attachments', async () => {
      mockArticles([{ ...richArticle, attachments: articles[0].attachments }]);
      loginAs('anonymous');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder_(user, 'Artigo rico');

      const card = cardOf('Artigo rico');
      const toggle = within(card).getByRole('button', {
        name: /ler artigo completo/i,
      });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');

      await user.click(toggle);

      const expanded = within(card).getByRole('button', { name: /recolher/i });
      expect(expanded).toHaveAttribute('aria-expanded', 'true');
      const body = card.querySelector(
        `#${expanded.getAttribute('aria-controls')}`,
      )!;
      expect(body).toHaveClass('article-content');
      expect(within(body as HTMLElement).getAllByRole('listitem')).toHaveLength(
        2,
      );
      expect(within(card).getByText('#t6')).toBeInTheDocument();
      expect(within(card).getByText('#t7')).toBeInTheDocument();
      expect(
        within(card).getByRole('link', { name: /manual\.pdf/i }),
      ).toBeInTheDocument();

      await user.click(expanded);

      expect(
        within(card).getByRole('button', { name: /ler artigo completo/i }),
      ).toHaveAttribute('aria-expanded', 'false');
      expect(card.querySelector('.article-content')).toBeNull();
      expect(within(card).queryByText('#t6')).not.toBeInTheDocument();
    });

    it('offers no expand button when nothing is hidden', async () => {
      mockArticles([
        {
          id: 'a-empty',
          title: 'Só título',
          content: '',
          visibility: 'PUBLIC',
          tags: ['x'],
          attachments: [],
        },
      ]);
      loginAs('anonymous');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder_(user, 'Só título');

      expect(
        screen.queryByRole('button', { name: /ler artigo completo/i }),
      ).not.toBeInTheDocument();
    });

    it('offers no expand button when the body is only empty markup', async () => {
      mockArticles([
        {
          id: 'a-markup',
          title: 'Corpo vazio',
          content: '<p></p>',
          visibility: 'PUBLIC',
          tags: ['x'],
          attachments: [],
        },
        {
          id: 'a-image',
          title: 'Só imagem',
          content: '<p><img src="/uploads/a.png" alt="Captura"></p>',
          visibility: 'PUBLIC',
          tags: [],
          attachments: [],
        },
      ]);
      loginAs('anonymous');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder_(user, 'Corpo vazio');

      expect(
        within(cardOf('Corpo vazio')).queryByRole('button', {
          name: /ler artigo completo/i,
        }),
      ).not.toBeInTheDocument();
      expect(
        within(cardOf('Só imagem')).getByRole('button', {
          name: /ler artigo completo/i,
        }),
      ).toBeInTheDocument();
    });

    it('keeps the title on its own line, with the tag, meta and actions outside its row', async () => {
      loginAs('ADMIN');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder(user);

      const heading = screen.getByRole('heading', { name: 'Artigo interno' });
      const card = cardOf('Artigo interno');
      expect(heading.parentElement).not.toContainElement(
        within(card).getByText('Interno'),
      );
      expect(heading.parentElement).not.toContainElement(
        within(card).getByRole('button', { name: /editar/i }),
      );
      expect(heading.parentElement).not.toContainElement(
        within(card).getByRole('button', { name: /excluir/i }),
      );
      expect(
        within(card).getByRole('button', { name: /editar/i }).parentElement,
      ).toHaveClass('flex-wrap');
    });

    it('puts the active tag filters in their own row, apart from the search and the new-article button', async () => {
      loginAs('AGENT');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder(user);

      await user.click(
        within(cardOf('Como abrir um chamado')).getByText('#senha'),
      );

      const chip = await screen.findByText('Tag: senha');
      const filters = screen.getByTestId('knowledge-active-filters');
      expect(filters).toContainElement(chip);
      expect(filters).toHaveClass('flex-wrap');
      expect(chip.closest('[data-ez-tag]')).toHaveClass('whitespace-nowrap');
      expect(filters).not.toContainElement(screen.getByRole('searchbox'));
      expect(filters).not.toContainElement(
        screen.getByRole('button', { name: '+ Novo artigo' }),
      );
    });

    it('tells an empty folder apart from a search, offering to create the first article to authors', async () => {
      mockArticles([]);
      loginAs('AGENT');
      const user = userEvent.setup();
      renderPage();
      await waitFor(() =>
        expect(screen.getByText('Suporte')).toBeInTheDocument(),
      );
      await user.click(screen.getByText('Suporte'));

      expect(
        await screen.findByText('Esta pasta ainda não tem artigos.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Nenhum artigo encontrado para a busca atual.'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Limpar busca e filtros' }),
      ).not.toBeInTheDocument();

      const buttons = screen.getAllByRole('button', { name: '+ Novo artigo' });
      expect(buttons).toHaveLength(2);
      await user.click(buttons[1]);
      expect(screen.getByLabelText(/título/i)).toBeInTheDocument();
      // O botão do cabeçalho fica na tela, desabilitado; o do estado vazio sai.
      const remaining = screen.getAllByRole('button', {
        name: '+ Novo artigo',
      });
      expect(remaining).toHaveLength(1);
      expect(remaining[0]).toBeDisabled();
    });

    it('shows readers an empty folder without a create action', async () => {
      mockArticles([]);
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderPage();
      await waitFor(() =>
        expect(screen.getByText('Suporte')).toBeInTheDocument(),
      );
      await user.click(screen.getByText('Suporte'));

      expect(
        await screen.findByText('Esta pasta ainda não tem artigos.'),
      ).toBeInTheDocument();
      expect(
        screen.getByText('Quando houver artigos, eles aparecem aqui.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: '+ Novo artigo' }),
      ).not.toBeInTheDocument();
    });

    it('offers "Limpar busca e filtros" when a search finds nothing, and clearing resets search and tags but keeps the sort', async () => {
      mockArticles((url) =>
        url.includes('search=') || url.includes('tags=') ? [] : articles,
      );
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder(user);

      await user.selectOptions(
        screen.getByLabelText('Ordenar por', { selector: 'select' }),
        'title_asc',
      );
      await user.type(screen.getByRole('searchbox'), 'zzz');

      expect(
        await screen.findByText('Nenhum artigo encontrado para a busca atual.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Esta pasta ainda não tem artigos.'),
      ).not.toBeInTheDocument();

      await user.click(
        screen.getByRole('button', { name: 'Limpar busca e filtros' }),
      );

      expect(screen.getByRole('searchbox')).toHaveValue('');
      expect(screen.getByRole('searchbox')).toHaveFocus();
      expect(
        await screen.findByText('Como abrir um chamado'),
      ).toBeInTheDocument();
      const urls = vi
        .mocked(api.get)
        .mock.calls.map((call) => call[0] as string);
      const last = urls.filter((u) => u.startsWith('/articles')).at(-1)!;
      expect(last).not.toContain('search=');
      expect(last).not.toContain('tags=');
      expect(last).toContain('sort=title_asc');
    });

    it('also offers to clear when only a tag filter finds nothing', async () => {
      mockArticles((url) => (url.includes('tags=') ? [] : articles));
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderPage();
      await openSupportFolder(user);

      await user.click(
        within(cardOf('Como abrir um chamado')).getByText('#senha'),
      );

      expect(
        await screen.findByText('Nenhum artigo encontrado para a busca atual.'),
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole('button', { name: 'Limpar busca e filtros' }),
      );
      expect(screen.queryByText('Tag: senha')).not.toBeInTheDocument();
      expect(
        await screen.findByText('Como abrir um chamado'),
      ).toBeInTheDocument();
    });

    it('shows a retryable error, not the empty message, when the query fails', async () => {
      let fail = true;
      mockArticles(() => (fail ? Promise.reject(new Error('boom')) : articles));
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderPage();
      await waitFor(() =>
        expect(screen.getByText('Suporte')).toBeInTheDocument(),
      );
      await user.click(screen.getByText('Suporte'));

      expect(
        await screen.findByText('Não foi possível carregar os artigos.'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/Nenhum artigo encontrado/),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText('Esta pasta ainda não tem artigos.'),
      ).not.toBeInTheDocument();

      fail = false;
      await user.click(
        screen.getByRole('button', { name: 'Tentar novamente' }),
      );

      expect(
        await screen.findByText('Como abrir um chamado'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Não foi possível carregar os artigos.'),
      ).not.toBeInTheDocument();
    });

    describe('when the refresh fails with a cached list (DMTE-548)', () => {
      const STALE = /Não foi possível atualizar os artigos/;

      async function openFolderThenFailRefresh(cached: unknown[] = articles) {
        let fail = false;
        let current: unknown[] = cached;
        mockArticles(() =>
          fail ? Promise.reject(new Error('boom')) : current,
        );
        loginAs('CLIENT');
        const user = userEvent.setup();
        renderPage();
        await waitFor(() =>
          expect(screen.getByText('Suporte')).toBeInTheDocument(),
        );
        await user.click(screen.getByText('Suporte'));
        await waitFor(() =>
          expect(screen.getByTestId('knowledge-articles')).toBeInTheDocument(),
        );
        await waitFor(() =>
          expect(
            screen.queryByText(/Carregando artigos/),
          ).not.toBeInTheDocument(),
        );

        fail = true;
        // Volta de foco da janela: o refetch real do React Query, com a mesma chave.
        fireEvent(window, new Event('visibilitychange'));
        const alert = await screen.findByRole('alert');
        return {
          user,
          alert,
          recover: (next: unknown[]) => {
            fail = false;
            current = next;
          },
        };
      }

      it('keeps the cached list under a stale-list warning when a refetch fails', async () => {
        const { alert } = await openFolderThenFailRefresh();

        expect(alert).toHaveTextContent(STALE);
        expect(alert).toHaveTextContent(/pode estar desatualizada/);
        expect(
          within(alert).getByRole('button', { name: 'Tentar novamente' }),
        ).toBeInTheDocument();
        expect(screen.getByText('Como abrir um chamado')).toBeInTheDocument();
        expect(
          screen.queryByText('Não foi possível carregar os artigos.'),
        ).not.toBeInTheDocument();
        const list = screen.getByTestId('knowledge-articles');
        expect(
          alert.compareDocumentPosition(list) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      });

      it('replaces the list and drops the warning when "Tentar novamente" succeeds', async () => {
        const { user, alert, recover } = await openFolderThenFailRefresh();
        recover([
          { ...articles[0], id: 'article-new', title: 'Artigo atualizado' },
        ]);

        await user.click(
          within(alert).getByRole('button', { name: 'Tentar novamente' }),
        );

        expect(
          await screen.findByText('Artigo atualizado'),
        ).toBeInTheDocument();
        expect(
          screen.queryByText('Como abrir um chamado'),
        ).not.toBeInTheDocument();
        expect(screen.queryByText(STALE)).not.toBeInTheDocument();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      });

      it('shows the load error, not the stale-list warning, when the cached list is empty', async () => {
        const { alert } = await openFolderThenFailRefresh([]);

        expect(alert).toHaveTextContent(
          'Não foi possível carregar os artigos.',
        );
        expect(screen.queryByText(STALE)).not.toBeInTheDocument();
        expect(
          screen.queryByText('Esta pasta ainda não tem artigos.'),
        ).not.toBeInTheDocument();
      });
    });

    describe('proportion, focus and color semantics (DMTE-535)', () => {
      const tagged = {
        id: 'article-tagged',
        title: 'Artigo com tags',
        content: '<p>Corpo do artigo</p>',
        visibility: 'PRIVATE',
        tags: ['senha', 'ajuda'],
        author: { id: 'u-1', name: 'Fulano' },
        updatedAt: '2026-01-10T10:00:00.000Z',
        attachments: [],
      };

      async function openAs(
        role: 'ADMIN' | 'CLIENT',
        list: unknown[] = [tagged],
      ) {
        mockArticles(list);
        loginAs(role);
        const user = userEvent.setup();
        renderPage();
        await waitFor(() =>
          expect(screen.getByText('Suporte')).toBeInTheDocument(),
        );
        await user.click(screen.getByText('Suporte'));
        await waitFor(() =>
          expect(
            screen.getByText(String((list[0] as { title: string }).title)),
          ).toBeInTheDocument(),
        );
        return user;
      }

      it('keeps the header and sort rows on the control height token, with no loose radius', async () => {
        await openAs('ADMIN');

        expect(
          screen.getByRole('button', { name: '+ Novo artigo' }),
        ).toHaveClass('h-[42px]');
        const toggle = screen.getByRole('button', {
          name: 'Exibir em lista',
        }).parentElement!;
        expect(toggle).toHaveClass(
          'h-[var(--control-height-md)]',
          'rounded-control',
        );
        expect(toggle.className).not.toMatch(/rounded-\[/);
        for (const name of ['Exibir em lista', 'Exibir em grade']) {
          expect(screen.getByRole('button', { name }).className).not.toMatch(
            /rounded-\[/,
          );
        }
      });

      it('keeps the Compartilhar button at the height of the access combo', async () => {
        const user = await openAs('ADMIN');
        await user.click(screen.getByRole('button', { name: '+ Novo artigo' }));
        fireEvent.change(
          screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
          { target: { value: 'PRIVATE' } },
        );

        expect(
          screen.getByRole('button', { name: 'Compartilhar' }),
        ).toHaveClass('h-[42px]');
      });

      it('aligns the card text actions with the card content, without the DS side padding', async () => {
        await openAs('ADMIN');
        const card = cardOf('Artigo com tags');

        for (const name of ['Ler artigo completo', 'Editar', 'Excluir']) {
          expect(within(card).getByRole('button', { name })).toHaveClass(
            'px-0',
          );
        }
      });

      it('uses the legible primary on the primary actions of the screen', async () => {
        const user = await openAs('ADMIN');
        const primary = ['bg-brand-600', 'border-brand-600'];
        expect(
          screen.getByRole('button', { name: '+ Novo artigo' }),
        ).toHaveClass(...primary);

        await user.click(screen.getByRole('button', { name: '+ Novo artigo' }));
        expect(screen.getByRole('button', { name: 'Salvar' })).toHaveClass(
          ...primary,
        );
        await user.click(
          screen.getByRole('button', { name: '+ Novo item de catálogo' }),
        );
        expect(screen.getByRole('button', { name: 'Adicionar' })).toHaveClass(
          ...primary,
        );
      });

      it('gives the clickable tag, the filter remove button and the view toggles the DS focus ring', async () => {
        const user = await openAs('ADMIN');
        const ring = ['ez-focus'];
        const card = cardOf('Artigo com tags');

        const tag = within(card).getByRole('button', { name: /#senha/ });
        expect(tag).toHaveClass('rounded-full', ...ring);
        for (const name of ['Exibir em lista', 'Exibir em grade']) {
          expect(screen.getByRole('button', { name })).toHaveClass(...ring);
        }

        await user.click(tag);
        expect(
          screen.getByLabelText('Remover filtro de tag senha'),
        ).toHaveClass('rounded-full', ...ring);
      });

      it('marks the active tag filter with aria-pressed and a decorative check, not only a color', async () => {
        const user = await openAs('ADMIN');
        // A lista remonta quando o filtro muda: busca o card de novo a cada leitura.
        const tag = (name: RegExp) =>
          within(cardOf('Artigo com tags')).getByRole('button', { name });

        expect(tag(/#senha/)).toHaveAttribute('aria-pressed', 'false');
        expect(tag(/#senha/).querySelector('svg')).toBeNull();

        await user.click(tag(/#senha/));
        await waitFor(() =>
          expect(tag(/#senha/)).toHaveAttribute('aria-pressed', 'true'),
        );
        expect(tag(/#senha/).querySelector('svg')).toHaveAttribute(
          'aria-hidden',
          'true',
        );
        expect(tag(/#ajuda/)).toHaveAttribute('aria-pressed', 'false');
      });

      it('shows Interno as a classification (petroleum with a lock), not as a yellow alert', async () => {
        await openAs('ADMIN');
        const tag = within(cardOf('Artigo com tags'))
          .getByText('Interno')
          .closest('[data-ez-tag]')!;

        expect(tag).toHaveClass('bg-petroleum-100');
        expect(tag.className).not.toMatch(/yellow/);
        expect(tag.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      });

      it('keeps "+ Novo artigo" on screen, disabled, while the form is open, and focuses the title', async () => {
        const user = await openAs('ADMIN');

        await user.click(screen.getByRole('button', { name: '+ Novo artigo' }));
        const button = screen.getByRole('button', { name: '+ Novo artigo' });
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute(
          'title',
          'O formulário de artigo já está aberto.',
        );
        expect(screen.getByLabelText(/título/i)).toHaveFocus();

        await user.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(
          screen.getByRole('button', { name: '+ Novo artigo' }),
        ).toBeEnabled();
      });

      it('focuses the title when the edit form opens from a card', async () => {
        const user = await openAs('ADMIN');

        await user.click(
          within(cardOf('Artigo com tags')).getByRole('button', {
            name: 'Editar',
          }),
        );

        expect(screen.getByLabelText(/título/i)).toHaveFocus();
      });

      it('aligns "+ Novo item de catálogo" to the start of the form as a DS tertiary button', async () => {
        const user = await openAs('ADMIN');
        await user.click(screen.getByRole('button', { name: '+ Novo artigo' }));

        expect(
          screen.getByRole('button', { name: '+ Novo item de catálogo' }),
        ).toHaveClass('self-start', 'px-0');
      });

      it('asks for confirmation in a dialog before deleting, and cancel or Escape keep the article', async () => {
        vi.mocked(api.delete).mockResolvedValue({ data: {} });
        const user = await openAs('ADMIN');

        await user.click(
          within(cardOf('Artigo com tags')).getByRole('button', {
            name: 'Excluir',
          }),
        );
        let dialog = await screen.findByRole('dialog');
        await user.click(
          within(dialog).getByRole('button', { name: 'Cancelar' }),
        );
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        await user.click(
          within(cardOf('Artigo com tags')).getByRole('button', {
            name: 'Excluir',
          }),
        );
        dialog = await screen.findByRole('dialog');
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

        expect(api.delete).not.toHaveBeenCalled();
        expect(window.confirm).not.toHaveBeenCalled();
      });
    });

    async function openSupportFolder_(
      user: ReturnType<typeof userEvent.setup>,
      title: string,
    ) {
      await waitFor(() =>
        expect(screen.getByText('Suporte')).toBeInTheDocument(),
      );
      await user.click(screen.getByText('Suporte'));
      await waitFor(() => expect(screen.getByText(title)).toBeInTheDocument());
    }
  });
});

// F3-29 (#474): Base de Conhecimento, parte 1 (KNW-01, 02, 03, 04, 06).
describe('KnowledgePage F3-29', () => {
  const restricted = {
    id: 'article-restricted',
    title: 'Artigo restrito',
    content: '<p>Corpo</p>',
    visibility: 'PRIVATE',
    tags: [],
    author: { id: 'u-1', name: 'Fulano' },
    updatedAt: '2026-01-10T10:00:00.000Z',
    attachments: [],
    autoShareWithNewOrganizations: true,
    allowedAgentGroups: [{ id: 'group-1', name: 'Suporte N1' }],
    allowedOrganizations: [
      { id: 'org-1', name: 'Cliente A' },
      { id: 'org-2', name: 'Cliente B' },
    ],
  };

  function LocationProbe() {
    const location = useLocation();
    return <div data-testid="location">{location.search}</div>;
  }

  function renderAt(entry: string) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route
              path="/knowledge"
              element={
                <>
                  <KnowledgePage />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  function mockArticleList(list: unknown[]) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/knowledge-folders'))
        return Promise.resolve({ data: folders });
      if (url.startsWith('/articles')) return Promise.resolve({ data: list });
      if (url.startsWith('/organizations'))
        return Promise.resolve({ data: organizations });
      if (url.startsWith('/service-catalog-items'))
        return Promise.resolve({ data: catalogItems });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  /** Abre a pasta Suporte pela interface (sem depender do query string). */
  async function renderInFolder() {
    renderAt('/knowledge');
    await userEvent.setup().click(await screen.findByText('Suporte'));
  }

  function articleCards(title: string) {
    return screen.getByRole('heading', { name: title }).closest('article')!;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet();
    useAuthStore.setState({ token: null, user: null });
    window.scrollTo = vi.fn();
  });

  describe('KNW-01: exclusão de artigo', () => {
    async function askToDelete() {
      loginAs('ADMIN');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');
      await user.click(
        within(articleCards('Como abrir um chamado')).getByRole('button', {
          name: 'Excluir',
        }),
      );
      const dialog = await screen.findByRole('dialog');
      return { user, dialog };
    }

    it('keeps the dialog open with the API message and the article listed when the API refuses', async () => {
      vi.mocked(api.delete).mockRejectedValueOnce({
        response: {
          status: 409,
          data: { message: 'Artigo em uso por um item do catálogo.' },
        },
      });
      const { user, dialog } = await askToDelete();

      await user.click(
        within(dialog).getByRole('button', { name: 'Confirmar' }),
      );

      await waitFor(() => {
        expect(
          within(screen.getByRole('dialog')).getByText(
            'Artigo em uso por um item do catálogo.',
          ),
        ).toBeInTheDocument();
      });
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('Como abrir um chamado')).toBeInTheDocument();
    });

    it('shows a generic message when the refusal carries none', async () => {
      vi.mocked(api.delete).mockRejectedValueOnce(new Error('Network Error'));
      const { user, dialog } = await askToDelete();

      await user.click(
        within(dialog).getByRole('button', { name: 'Confirmar' }),
      );

      expect(
        await within(await screen.findByRole('dialog')).findByText(
          'Não foi possível excluir o artigo.',
        ),
      ).toBeInTheDocument();
    });

    it('keeps the dialog open with the confirm button busy while the request is pending, and closes on success', async () => {
      let finish: (value: unknown) => void = () => undefined;
      vi.mocked(api.delete).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      const { user, dialog } = await askToDelete();

      await user.click(
        within(dialog).getByRole('button', { name: 'Confirmar' }),
      );

      const confirm = within(screen.getByRole('dialog')).getByRole('button', {
        name: /Confirmar/,
      });
      expect(confirm).toHaveAttribute('aria-busy', 'true');
      expect(screen.getByRole('dialog')).toBeInTheDocument();

      finish({ data: {} });
      await waitFor(() =>
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
      );
    });

    it('clears the previous error when the dialog is opened again', async () => {
      vi.mocked(api.delete).mockRejectedValueOnce({
        response: { status: 403, data: { message: 'Sem permissão.' } },
      });
      const { user, dialog } = await askToDelete();
      await user.click(
        within(dialog).getByRole('button', { name: 'Confirmar' }),
      );
      await screen.findByText('Sem permissão.');
      await user.click(
        within(screen.getByRole('dialog')).getByRole('button', {
          name: 'Cancelar',
        }),
      );

      await user.click(
        within(articleCards('Como abrir um chamado')).getByRole('button', {
          name: 'Excluir',
        }),
      );

      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      expect(screen.queryByText('Sem permissão.')).not.toBeInTheDocument();
    });

    it('offers Excluir only to an ADMIN, not to an AGENT', async () => {
      loginAs('AGENT');
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');

      const card = articleCards('Como abrir um chamado');
      expect(
        within(card).getByRole('button', { name: 'Editar' }),
      ).toBeInTheDocument();
      expect(
        within(card).queryByRole('button', { name: 'Excluir' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('KNW-02: salvar e cancelar o artigo', () => {
    async function openEdit() {
      loginAs('AGENT');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');
      await user.click(
        within(articleCards('Como abrir um chamado')).getByRole('button', {
          name: 'Editar',
        }),
      );
      return user;
    }

    it('shows the API message in the error alert when the save is refused', async () => {
      vi.mocked(api.patch).mockRejectedValueOnce({
        response: {
          status: 400,
          data: { message: 'Título já existe nesta pasta.' },
        },
      });
      const user = await openEdit();

      await user.click(screen.getByRole('button', { name: 'Atualizar' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Falha ao atualizar o artigo.');
      expect(alert).toHaveTextContent('Título já existe nesta pasta.');
    });

    it('confirms a successful update with a toast', async () => {
      vi.mocked(api.patch).mockResolvedValueOnce({ data: {} });
      const user = await openEdit();

      await user.click(screen.getByRole('button', { name: 'Atualizar' }));

      expect(await screen.findByText('Artigo atualizado.')).toBeInTheDocument();
      expect(screen.queryByLabelText(/título/i)).not.toBeInTheDocument();
    });

    it('confirms a successful creation with a toast', async () => {
      vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'article-9' } });
      loginAs('AGENT');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');
      await user.click(screen.getByRole('button', { name: '+ Novo artigo' }));
      await user.type(screen.getByLabelText(/título/i), 'Novo');

      await user.click(screen.getByRole('button', { name: 'Salvar' }));

      expect(await screen.findByText('Artigo salvo.')).toBeInTheDocument();
    });

    it('asks before discarding an edited title, and "Continuar editando" keeps the form and the text', async () => {
      const user = await openEdit();
      await user.type(screen.getByLabelText(/título/i), ' alterado');

      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      const dialog = await screen.findByRole('dialog');
      expect(
        within(dialog).getByText('Descartar alterações?'),
      ).toBeInTheDocument();
      await user.click(
        within(dialog).getByRole('button', { name: 'Continuar editando' }),
      );
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.getByLabelText(/título/i)).toHaveValue(
        'Como abrir um chamado alterado',
      );
    });

    it('closes the form when the discard is confirmed', async () => {
      const user = await openEdit();
      await user.type(screen.getByLabelText(/título/i), ' alterado');
      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      await user.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: 'Descartar',
        }),
      );

      expect(screen.queryByLabelText(/título/i)).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('asks before discarding an edited body', async () => {
      const user = await openEdit();
      const editable = screen
        .getByTestId('article-content-editor')
        .querySelector('[contenteditable="true"]') as HTMLElement;
      editable.innerHTML = '<p>Outro conteúdo</p>';
      editable.dispatchEvent(new Event('input', { bubbles: true }));

      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(await screen.findByRole('dialog')).toBeInTheDocument();
    }, 20000);

    it('closes without asking when nothing changed', async () => {
      const user = await openEdit();

      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/título/i)).not.toBeInTheDocument();
    });
  });

  describe('KNW-03: estado na URL', () => {
    it('opens the folder and fills the search from the query string', async () => {
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1&q=senha');

      expect(
        await screen.findByText('Como abrir um chamado'),
      ).toBeInTheDocument();
      expect(screen.getByRole('searchbox')).toHaveValue('senha');
      expect(api.get).toHaveBeenCalledWith(
        '/articles?search=senha&folderId=folder-1',
      );
    });

    it('restores tags, sort and view mode from the query string', async () => {
      loginAs('CLIENT');
      renderAt(
        '/knowledge?folder=folder-1&tags=senha,ajuda&sort=title_asc&view=grid',
      );

      await screen.findByText('Como abrir um chamado');
      expect(screen.getByText('Tag: senha')).toBeInTheDocument();
      expect(screen.getByText('Tag: ajuda')).toBeInTheDocument();
      expect(
        screen.getByLabelText('Ordenar por', { selector: 'select' }),
      ).toHaveValue('title_asc');
      expect(screen.getByTestId('knowledge-articles')).toHaveAttribute(
        'data-view-mode',
        'grid',
      );
      expect(api.get).toHaveBeenCalledWith(
        '/articles?tags=senha%2Cajuda&sort=title_asc&folderId=folder-1',
      );
    });

    it('restores the page from the query string', async () => {
      const many = Array.from({ length: 12 }, (_, i) => ({
        id: `extra-${i}`,
        title: `Artigo ${i}`,
        content: 'Conteúdo',
        visibility: 'PUBLIC',
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      }));
      mockArticleList(many);
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1&page=2');

      expect(await screen.findByText('Artigo 11')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Página 2' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(screen.queryByText('Artigo 0')).not.toBeInTheDocument();
    });

    it('shows the last page when the page in the URL is past the end', async () => {
      mockArticleList(
        Array.from({ length: 12 }, (_, i) => ({
          id: `extra-${i}`,
          title: `Artigo ${i}`,
          content: 'Conteúdo',
          visibility: 'PUBLIC',
          tags: [],
          updatedAt: '2026-01-01T00:00:00.000Z',
        })),
      );
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1&page=9');

      expect(await screen.findByText('Artigo 11')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Página 2' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('falls back to the folders grid when the folder in the URL does not exist', async () => {
      loginAs('CLIENT');
      renderAt('/knowledge?folder=pasta-inexistente&q=senha');

      expect(
        await screen.findByRole('heading', { name: 'Base de Conhecimento' }),
      ).toBeInTheDocument();
      expect(screen.getByText('Suporte')).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent(/^$/),
      );
    });

    it('writes folder, search, tag, sort, view and page to the URL as the user navigates', async () => {
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderAt('/knowledge');
      await user.click(await screen.findByText('Suporte'));
      await screen.findByText('Como abrir um chamado');
      expect(screen.getByTestId('location')).toHaveTextContent(
        'folder=folder-1',
      );

      await user.click(screen.getByLabelText('Exibir em grade'));
      expect(screen.getByTestId('location')).toHaveTextContent('view=grid');

      await user.selectOptions(
        screen.getByLabelText('Ordenar por', { selector: 'select' }),
        'title_desc',
      );
      expect(screen.getByTestId('location')).toHaveTextContent(
        'sort=title_desc',
      );

      await user.click(screen.getByTitle('Filtrar por senha'));
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent('tags=senha'),
      );

      fireEvent.change(screen.getByRole('searchbox'), {
        target: { value: 'chamado' },
      });
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent('q=chamado'),
      );
    });

    it('returns to the folders grid and drops the folder from the URL through the breadcrumb', async () => {
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderAt('/knowledge?folder=folder-1&q=senha');
      await screen.findByText('Como abrir um chamado');

      await user.click(screen.getByText('Pastas'));

      expect(
        await screen.findByRole('heading', { name: 'Base de Conhecimento' }),
      ).toBeInTheDocument();
      expect(screen.getByTestId('location')).not.toHaveTextContent('folder=');
    });

    it('keeps the default values out of the URL', async () => {
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1');
      await screen.findByText('Como abrir um chamado');

      expect(screen.getByTestId('location')).toHaveTextContent(
        /^\?folder=folder-1$/,
      );
    });
  });

  describe('KNW-04: busca com debounce e lista anterior visível', () => {
    it('sends one request for the final text after the debounce, not one per keystroke', async () => {
      loginAs('CLIENT');
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');
      vi.mocked(api.get).mockClear();
      mockApiGet();

      const box = screen.getByRole('searchbox');
      fireEvent.change(box, { target: { value: 's' } });
      fireEvent.change(box, { target: { value: 'se' } });
      fireEvent.change(box, { target: { value: 'sen' } });
      expect(box).toHaveValue('sen');
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(
        vi
          .mocked(api.get)
          .mock.calls.filter((c) => String(c[0]).includes('search=')),
      ).toHaveLength(0);

      await waitFor(() => {
        expect(
          vi
            .mocked(api.get)
            .mock.calls.some(
              (c) => c[0] === '/articles?search=sen&folderId=folder-1',
            ),
        ).toBe(true);
      });
      expect(
        vi
          .mocked(api.get)
          .mock.calls.filter((c) => String(c[0]).includes('search=')),
      ).toHaveLength(1);
    });

    it('keeps the previous cards on screen, with no full spinner, while the new search loads', async () => {
      loginAs('CLIENT');
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');
      vi.mocked(api.get).mockImplementation((url: string) => {
        if (url.startsWith('/articles?search='))
          return new Promise(() => undefined);
        return Promise.resolve({
          data: url.startsWith('/knowledge-folders') ? folders : articles,
        });
      });

      fireEvent.change(screen.getByRole('searchbox'), {
        target: { value: 'senha' },
      });
      await waitFor(() => {
        expect(
          vi
            .mocked(api.get)
            .mock.calls.some((c) =>
              String(c[0]).startsWith('/articles?search=senha'),
            ),
        ).toBe(true);
      });

      expect(screen.getByText('Como abrir um chamado')).toBeInTheDocument();
      expect(
        screen.queryByText('Carregando artigos...'),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(/Nenhum artigo encontrado/),
      ).not.toBeInTheDocument();
    });

    it('does not show the articles of another folder as placeholder', async () => {
      const second = [
        ...folders,
        {
          id: 'folder-2',
          name: 'Financeiro',
          description: null,
          icon: null,
          _count: { articles: 0 },
        },
      ];
      vi.mocked(api.get).mockImplementation((url: string) => {
        if (url.startsWith('/knowledge-folders'))
          return Promise.resolve({ data: second });
        if (url.includes('folderId=folder-2'))
          return new Promise(() => undefined);
        if (url.startsWith('/articles'))
          return Promise.resolve({ data: articles });
        return Promise.resolve({ data: [] });
      });
      loginAs('CLIENT');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');

      await user.click(screen.getByText('Pastas'));
      await user.click(await screen.findByText('Financeiro'));

      expect(
        await screen.findByText('Carregando artigos...'),
      ).toBeInTheDocument();
      expect(
        screen.queryByText('Como abrir um chamado'),
      ).not.toBeInTheDocument();
    });

    it('applies clearing the filters immediately, without waiting for the debounce', async () => {
      loginAs('CLIENT');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Como abrir um chamado');
      mockArticleList([]);
      fireEvent.change(screen.getByRole('searchbox'), {
        target: { value: 'zzz' },
      });
      await screen.findByText('Nenhum artigo encontrado para a busca atual.');

      await user.click(
        screen.getByRole('button', { name: 'Limpar busca e filtros' }),
      );

      expect(screen.getByRole('searchbox')).toHaveValue('');
      expect(screen.getByTestId('location')).not.toHaveTextContent('q=');
      await waitFor(() => {
        expect(vi.mocked(api.get).mock.calls.at(-1)?.[0]).toBe(
          '/articles?folderId=folder-1',
        );
      });
    });
  });

  describe('KNW-06: compartilhamento', () => {
    async function openRestrictedForm() {
      mockArticleList([restricted]);
      loginAs('AGENT');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Artigo restrito');
      await user.click(
        within(articleCards('Artigo restrito')).getByRole('button', {
          name: 'Editar',
        }),
      );
      return user;
    }

    it('sends empty lists and no auto-share when a Privado article is saved as Público', async () => {
      vi.mocked(api.patch).mockResolvedValueOnce({ data: {} });
      const user = await openRestrictedForm();

      await user.selectOptions(
        screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
        'PUBLIC',
      );
      await user.click(screen.getByRole('button', { name: 'Atualizar' }));

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith(
          '/articles/article-restricted',
          expect.objectContaining({
            visibility: 'PUBLIC',
            agentGroupIds: [],
            organizationIds: [],
            autoShareWithNewOrganizations: false,
          }),
        );
      });
    });

    it('keeps the lists and the auto-share when the article stays Privado', async () => {
      vi.mocked(api.patch).mockResolvedValueOnce({ data: {} });
      const user = await openRestrictedForm();

      await user.click(screen.getByRole('button', { name: 'Atualizar' }));

      await waitFor(() => {
        expect(api.patch).toHaveBeenCalledWith(
          '/articles/article-restricted',
          expect.objectContaining({
            visibility: 'PRIVATE',
            agentGroupIds: ['group-1'],
            organizationIds: ['org-1', 'org-2'],
            autoShareWithNewOrganizations: true,
          }),
        );
      });
    });

    it('summarizes the chosen groups and clients next to Compartilhar, only while Privado', async () => {
      const user = await openRestrictedForm();

      expect(screen.getByText('1 grupo, 2 clientes')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Compartilhar' }),
      ).toBeInTheDocument();

      await user.selectOptions(
        screen.getByLabelText(/tipo de acesso/i, { selector: 'select' }),
        'PUBLIC',
      );
      expect(screen.queryByText('1 grupo, 2 clientes')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Compartilhar' }),
      ).not.toBeInTheDocument();
    });

    it('shows no summary for a Privado article with nothing chosen', async () => {
      loginAs('AGENT');
      const user = userEvent.setup();
      await renderInFolder();
      await screen.findByText('Artigo interno');
      await user.click(
        within(articleCards('Artigo interno')).getByRole('button', {
          name: 'Editar',
        }),
      );

      expect(
        screen.getByRole('button', { name: 'Compartilhar' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/^[0-9]+ (grupos?|clientes?)/),
      ).not.toBeInTheDocument();
    });
  });

  describe('KNW-05: paginação com EzPagination no cliente', () => {
    const many = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `extra-${i}`,
        title: `Artigo ${i}`,
        content: 'Conteúdo',
        visibility: 'PUBLIC',
        tags: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      }));
    const realMatchMedia = window.matchMedia;
    const realScrollIntoView = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn();
    const T = { timeout: 5000 };

    function setReducedMotion(reduce: boolean) {
      window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: reduce && query.includes('prefers-reduced-motion'),
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
      })) as unknown as typeof window.matchMedia;
    }

    beforeEach(() => {
      scrollIntoView.mockClear();
      Element.prototype.scrollIntoView = scrollIntoView;
    });
    afterEach(() => {
      window.matchMedia = realMatchMedia;
      Element.prototype.scrollIntoView = realScrollIntoView;
    });

    it('renders the DS pagination nav instead of the old Anterior/Próxima buttons', async () => {
      mockArticleList(many(12));
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1');

      expect(await screen.findByText('Artigo 0', {}, T)).toBeInTheDocument();
      expect(
        screen.getByRole('navigation', { name: 'Paginação' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Anterior' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Próxima' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/^Página \d+ de \d+$/)).not.toBeInTheDocument();
    });

    it('announces the article count in a polite live region, in the plural', async () => {
      mockArticleList(many(12));
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1');

      const count = await screen.findByText('12 artigos', {}, T);
      expect(count).toHaveAttribute('aria-live', 'polite');
    });

    it('uses the singular for a single article and shows no pagination', async () => {
      mockArticleList(many(1));
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1');

      expect(await screen.findByText('1 artigo', {}, T)).toHaveAttribute(
        'aria-live',
        'polite',
      );
      expect(
        screen.queryByRole('navigation', { name: 'Paginação' }),
      ).not.toBeInTheDocument();
    });

    it('shows neither pagination nor a count for an empty folder', async () => {
      mockArticleList([]);
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1');

      expect(
        await screen.findByText('Esta pasta ainda não tem artigos.', {}, T),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('navigation', { name: 'Paginação' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText(/^\d+ artigos?$/)).not.toBeInTheDocument();
    });

    it('goes to the chosen page, writes it to the URL and keeps the total', async () => {
      mockArticleList(many(25));
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderAt('/knowledge?folder=folder-1');
      await screen.findByText('Artigo 0', {}, T);

      await user.click(screen.getByRole('button', { name: 'Página 3' }));

      expect(await screen.findByText('Artigo 24', {}, T)).toBeInTheDocument();
      expect(screen.queryByText('Artigo 0')).not.toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent('page=3');
      expect(screen.getByText('25 artigos')).toBeInTheDocument();
    });

    it('returns to page 1 when the sort changes', async () => {
      mockArticleList(many(25));
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderAt('/knowledge?folder=folder-1&page=3');
      await screen.findByText('Artigo 24', {}, T);

      await user.selectOptions(
        screen.getByLabelText('Ordenar por', { selector: 'select' }),
        'title_asc',
      );

      await waitFor(
        () =>
          expect(screen.getByTestId('location')).not.toHaveTextContent('page='),
        T,
      );
      expect(screen.getByRole('button', { name: 'Página 1' })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('scrolls the list into view smoothly when the page changes and motion is allowed', async () => {
      setReducedMotion(false);
      mockArticleList(many(12));
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderAt('/knowledge?folder=folder-1');
      await screen.findByText('Artigo 0', {}, T);
      scrollIntoView.mockClear();

      await user.click(screen.getByRole('button', { name: 'Próxima página' }));

      await waitFor(
        () =>
          expect(scrollIntoView).toHaveBeenCalledWith(
            expect.objectContaining({ behavior: 'smooth', block: 'start' }),
          ),
        T,
      );
    });

    it('scrolls without animation when the user prefers reduced motion', async () => {
      setReducedMotion(true);
      mockArticleList(many(12));
      loginAs('CLIENT');
      const user = userEvent.setup();
      renderAt('/knowledge?folder=folder-1');
      await screen.findByText('Artigo 0', {}, T);
      scrollIntoView.mockClear();

      await user.click(screen.getByRole('button', { name: 'Próxima página' }));

      await waitFor(
        () =>
          expect(scrollIntoView).toHaveBeenCalledWith(
            expect.objectContaining({ behavior: 'auto' }),
          ),
        T,
      );
      expect(
        scrollIntoView.mock.calls.some(
          (c) => (c[0] as { behavior?: string }).behavior === 'smooth',
        ),
      ).toBe(false);
    });

    it('does not scroll on first render', async () => {
      mockArticleList(many(12));
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1&page=2');
      await screen.findByText('Artigo 11', {}, T);

      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});

// F3-30 (#480): Base de Conhecimento, parte 2 (KNW-07, 08, 10, 11).
describe('KnowledgePage F3-30', () => {
  function LocationProbe() {
    const location = useLocation();
    return <div data-testid="location">{location.search}</div>;
  }

  function renderAt(entry: string) {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route
              path="/knowledge"
              element={
                <>
                  <KnowledgePage />
                  <LocationProbe />
                </>
              }
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  function mockArticles(pick: (url: string) => unknown[] = () => articles) {
    vi.mocked(api.get).mockImplementation((url: string) => {
      if (url.startsWith('/knowledge-folders'))
        return Promise.resolve({ data: folders });
      if (url.startsWith('/articles'))
        return Promise.resolve({ data: pick(url) });
      if (url.startsWith('/organizations'))
        return Promise.resolve({ data: organizations });
      if (url.startsWith('/service-catalog-items'))
        return Promise.resolve({ data: catalogItems });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  }

  const realMatchMedia = window.matchMedia;
  const realScrollIntoView = Element.prototype.scrollIntoView;
  const scrollIntoView = vi.fn();

  function setReducedMotion(reduce: boolean) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as unknown as typeof window.matchMedia;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    mockArticles();
    useAuthStore.setState({ token: null, user: null });
    window.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    window.matchMedia = realMatchMedia;
    Element.prototype.scrollIntoView = realScrollIntoView;
  });

  async function openFolderAs(
    role: 'ADMIN' | 'AGENT' | 'CLIENT' | 'anonymous',
    entry = '/knowledge?folder=folder-1',
  ) {
    loginAs(role);
    const user = userEvent.setup();
    renderAt(entry);
    await screen.findByText('Como abrir um chamado');
    return user;
  }

  function cardOf(title: string) {
    return screen.getByRole('heading', { name: title }).closest('article')!;
  }

  describe('KNW-07: tags com sugestões e lista para filtrar', () => {
    it('suggests the tags already used when typing in the tags field', async () => {
      const user = await openFolderAs('AGENT');
      await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));

      await user.type(screen.getByRole('combobox', { name: 'Tags' }), 'sen');

      expect(screen.getByRole('option', { name: 'senha' })).toBeInTheDocument();
      expect(
        screen.queryByRole('option', { name: 'ajuda' }),
      ).not.toBeInTheDocument();
    });

    it('does not duplicate a tag typed with another casing and saves it with the existing casing', async () => {
      vi.mocked(api.post).mockResolvedValue({ data: { id: 'article-3' } });
      const user = await openFolderAs('AGENT');
      await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));
      await user.type(screen.getByLabelText(/título/i), 'Novo');

      const field = screen.getByRole('combobox', { name: 'Tags' });
      await user.type(field, 'Senha{Enter}');
      await user.type(field, 'SENHA{Enter}');
      await user.click(screen.getByRole('button', { name: /salvar/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/articles',
          expect.objectContaining({ tags: ['senha'] }),
        );
      });
    });

    it('keeps the text typed in the tags field when the user goes straight to Salvar', async () => {
      vi.mocked(api.post).mockResolvedValue({ data: { id: 'article-3' } });
      const user = await openFolderAs('AGENT');
      await user.click(screen.getByRole('button', { name: /\+ novo artigo/i }));
      await user.type(screen.getByLabelText(/título/i), 'Novo');

      await user.type(screen.getByRole('combobox', { name: 'Tags' }), 'rh');
      await user.click(screen.getByRole('button', { name: /salvar/i }));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith(
          '/articles',
          expect.objectContaining({ tags: ['rh'] }),
        );
      });
    });

    it('lists the existing tags as a filter without opening any card', async () => {
      const user = await openFolderAs('CLIENT');
      const group = screen.getByRole('group', { name: 'Filtrar por tag' });

      expect(
        within(group)
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['ajuda', 'interno', 'senha']);
      expect(
        within(group).getByRole('button', { name: 'senha' }),
      ).toHaveAttribute('aria-pressed', 'false');

      await user.click(within(group).getByRole('button', { name: 'senha' }));

      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent('tags=senha'),
      );
      expect(
        within(group).getByRole('button', { name: 'senha' }),
      ).toHaveAttribute('aria-pressed', 'true');
      await user.click(within(group).getByRole('button', { name: 'senha' }));
      await waitFor(() =>
        expect(screen.getByTestId('location')).not.toHaveTextContent('tags='),
      );
    });

    it('keeps offering every tag of the folder while a tag filter narrows the list', async () => {
      mockArticles((url) => (url.includes('tags=') ? [articles[0]] : articles));
      loginAs('CLIENT');
      renderAt('/knowledge?folder=folder-1&tags=senha');
      await screen.findByText('Como abrir um chamado');

      const group = await screen.findByRole('group', {
        name: 'Filtrar por tag',
      });
      await waitFor(() => {
        expect(
          within(group).getByRole('button', { name: 'interno' }),
        ).toBeInTheDocument();
      });
      expect(screen.queryByText('Artigo interno')).not.toBeInTheDocument();
    });

    it('shows no tag filter when the folder has no tags', async () => {
      mockArticles(() => [{ ...articles[0], tags: [] }]);
      await openFolderAs('CLIENT');
      expect(
        screen.queryByRole('group', { name: 'Filtrar por tag' }),
      ).not.toBeInTheDocument();
    });
  });

  describe('KNW-08: alvo do botão de remover filtro', () => {
    it('gives the remove button of an active tag filter a 24x24 px target', async () => {
      await openFolderAs('CLIENT', '/knowledge?folder=folder-1&tags=senha');
      const remove = await screen.findByRole('button', {
        name: 'Remover filtro de tag senha',
      });
      expect(remove).toHaveClass('h-6', 'w-6');
      expect(remove).not.toHaveClass('h-4');
    });
  });

  describe('KNW-10: EzPageLayout e EzPageHeader', () => {
    it('puts the title, breadcrumb, search and Novo artigo in the page header, without its own padding', async () => {
      await openFolderAs('AGENT');

      const heading = screen.getByRole('heading', {
        level: 1,
        name: 'Base de Conhecimento (FAQ)',
      });
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      const header = heading.closest('div.border-b') as HTMLElement;
      expect(header).not.toBeNull();
      expect(within(header).getByText('Pastas')).toBeInTheDocument();
      expect(within(header).getByRole('searchbox')).toBeInTheDocument();
      expect(
        within(header).getByRole('button', { name: /\+ novo artigo/i }),
      ).toBeInTheDocument();
      expect(document.body.querySelector('.p-8')).toBeNull();
    });

    it('keeps the public-only notice for an anonymous visitor', async () => {
      await openFolderAs('anonymous');
      expect(
        screen.getByText('Exibindo apenas artigos públicos'),
      ).toBeInTheDocument();
    });

    it('uses the page header on the folders grid too, with Nova pasta as its action', async () => {
      loginAs('AGENT');
      renderAt('/knowledge');
      const heading = await screen.findByRole('heading', {
        level: 1,
        name: 'Base de Conhecimento',
      });
      const header = heading.closest('div.border-b') as HTMLElement;
      expect(header).not.toBeNull();
      expect(
        within(header).getByRole('button', { name: /\+ nova pasta/i }),
      ).toBeInTheDocument();
      expect(document.body.querySelector('.p-8')).toBeNull();
    });
  });

  describe('KNW-11: edição com barra de ações fixa e sem animação forçada', () => {
    async function startEdit(reduceMotion: boolean) {
      setReducedMotion(reduceMotion);
      const user = await openFolderAs('AGENT');
      await user.click(
        within(cardOf('Como abrir um chamado')).getByRole('button', {
          name: 'Editar',
        }),
      );
      await screen.findByRole('button', { name: 'Atualizar' });
      return user;
    }

    it('does not scroll smoothly when the user prefers reduced motion', async () => {
      await startEdit(true);
      const smooth = (call: unknown[]) =>
        (call[0] as { behavior?: string } | undefined)?.behavior === 'smooth';
      expect(vi.mocked(window.scrollTo).mock.calls.some(smooth)).toBe(false);
      expect(scrollIntoView.mock.calls.some(smooth)).toBe(false);
    });

    it('brings the form into view smoothly when motion is allowed', async () => {
      await startEdit(false);
      expect(scrollIntoView).toHaveBeenCalledWith(
        expect.objectContaining({ behavior: 'smooth' }),
      );
    });

    it('keeps Atualizar and Cancelar in the same sticky bar', async () => {
      await startEdit(false);
      const bar = screen
        .getByRole('button', { name: 'Atualizar' })
        .closest('.sticky') as HTMLElement;
      expect(bar).not.toBeNull();
      expect(bar).toHaveClass('bottom-0');
      expect(
        within(bar).getByRole('button', { name: 'Cancelar' }),
      ).toBeInTheDocument();
    });
  });
});
