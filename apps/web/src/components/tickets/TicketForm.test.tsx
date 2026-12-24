import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TicketForm } from './TicketForm';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';

vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn(),
  },
}));

function renderForm(
  props: Partial<React.ComponentProps<typeof TicketForm>> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onSubmit = props.onSubmit ?? vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <TicketForm onSubmit={onSubmit} {...props} />
    </QueryClientProvider>,
  );
  return { onSubmit: onSubmit as ReturnType<typeof vi.fn> };
}

function mockApiGet(overrides: Record<string, unknown> = {}) {
  vi.mocked(api.get).mockImplementation((url: string) => {
    if (url === '/organizations') {
      return Promise.resolve({
        data: overrides.organizations ?? [{ id: 'org-1', name: 'Acme Corp' }],
      });
    }
    if (url === '/service-desks') {
      return Promise.resolve({
        data: overrides.serviceDesks ?? [{ id: 'sd-1', name: 'Suporte N1' }],
      });
    }
    if (url === '/users') {
      return Promise.resolve({
        data: overrides.users ?? [
          { id: 'u-1', name: 'Alice', organizationId: 'org-1' },
          { id: 'u-2', name: 'Bob', organizationId: 'org-2' },
        ],
      });
    }
    if (url === '/tickets') {
      return Promise.resolve({
        data: overrides.tickets ?? [
          { id: 'tkt-parent-1', protocol: 'AP-1', title: 'Issue original' },
        ],
      });
    }
    return Promise.resolve({ data: [] });
  });
}

async function fillRequiredFields(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/título \(assunto\)/i), 'Algo quebrou');
  await user.selectOptions(
    screen.getByLabelText(/^mesa/i, { selector: 'select' }),
    'sd-1',
  );
  const editable = screen
    .getByTestId('ticket-description')
    .querySelector('[contenteditable="true"]') as HTMLElement;
  editable.innerHTML = '<p>Descrição do problema.</p>';
  editable.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('TicketForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
    mockApiGet();
  });

  it('renders all core fields', async () => {
    renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    expect(screen.getByLabelText(/título \(assunto\)/i)).toBeInTheDocument();
    expect(screen.getByText(/descrição detalhada/i)).toBeInTheDocument();
    expect(
      screen.getByLabelText(/^mesa/i, { selector: 'select' }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/prioridade/i, { selector: 'select' }),
    ).toBeInTheDocument();
  });

  it('shows the submit error banner when submitError is set', () => {
    renderForm({ submitError: 'Algo deu errado no servidor.' });
    expect(
      screen.getByText('Algo deu errado no servidor.'),
    ).toBeInTheDocument();
  });

  it('AC-12: announces the submit error as an alert (DS EzAlert)', () => {
    renderForm({ submitError: 'Algo deu errado no servidor.' });
    expect(screen.queryByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Algo deu errado no servidor.',
    );
  });

  it('AC-12: shows no alert when there is no submit error', () => {
    renderForm({ submitError: null });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables submit buttons while isSubmitting is true', () => {
    renderForm({ isSubmitting: true });
    expect(screen.getByRole('button', { name: /enviando/i })).toBeDisabled();
    expect(
      screen.getByRole('button', { name: /salvar e criar novo/i }),
    ).toBeDisabled();
  });

  it('disables the Cliente and Solicitante fields for CLIENT role users', async () => {
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u-1',
        email: 'client@example.com',
        role: 'CLIENT',
        organizationId: 'org-1',
      },
    });
    renderForm();
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/organizations', {
        params: { active: true },
      }),
    );

    expect(screen.getByLabelText('Cliente')).toBeDisabled();
    expect(screen.getByLabelText('Solicitante')).toBeDisabled();
  });

  it('keeps the Cliente and Solicitante fields enabled for ADMIN/AGENT role users', async () => {
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u-1',
        email: 'admin@example.com',
        role: 'ADMIN',
        organizationId: null,
      },
    });
    renderForm();
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/organizations', {
        params: { active: true },
      }),
    );

    expect(screen.getByLabelText('Cliente')).not.toBeDisabled();
    expect(screen.getByLabelText('Solicitante')).not.toBeDisabled();
  });

  it('locks title, service desk and priority when a catalogOverride is supplied', async () => {
    renderForm({
      catalogOverride: {
        id: 'item-1',
        title: 'Troca de Teclado',
        description: null,
        icon: null,
        defaultServiceDeskId: 'sd-1',
        defaultPriority: 'HIGH',
      },
    });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    expect(screen.getByLabelText(/título \(assunto\)/i)).toBeDisabled();
    expect(
      screen.getByLabelText(/^mesa/i, { selector: 'select' }),
    ).toBeDisabled();
    expect(
      screen.getByLabelText(/prioridade/i, { selector: 'select' }),
    ).toBeDisabled();
    expect(screen.getByLabelText(/título \(assunto\)/i)).toHaveValue(
      'Troca de Teclado',
    );
  });

  it('toggles the schedule date field on and off via the "Agendar Ticket" button', async () => {
    const user = userEvent.setup();
    renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    expect(
      screen.queryByLabelText(/data para agendamento/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /agendar ticket/i }));
    expect(screen.getByText('Data para Agendamento')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /cancelar agendamento/i }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: /cancelar agendamento/i }),
    );
    expect(screen.queryByText('Data para Agendamento')).not.toBeInTheDocument();
  });

  it('shows a validation error and blocks submit when title/description/service desk are empty', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    await user.click(screen.getByRole('button', { name: /abrir chamado/i }));

    expect(
      await screen.findByText(/descrição é obrigatória/i),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits with saveAndNew: true when "Salvar e criar novo" is clicked', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    await fillRequiredFields(user);
    await user.click(
      screen.getByRole('button', { name: /salvar e criar novo/i }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Algo quebrou', saveAndNew: true }),
      );
    });
  });

  it('submits without saveAndNew when the primary "Abrir chamado" button is clicked', async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    await fillRequiredFields(user);
    await user.click(screen.getByRole('button', { name: /abrir chamado/i }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalled();
    });
    const submittedValues = onSubmit.mock.calls[0][0];
    expect(submittedValues).toMatchObject({ title: 'Algo quebrou' });
    expect(submittedValues.saveAndNew).not.toBe(true);
  });

  it('attaches a file via EzUpload and removes it again via the file item remove button', async () => {
    const user = userEvent.setup();
    renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    const file = new File(['conteudo'], 'foto.png', { type: 'image/png' });
    const fileInput = document.querySelector(
      'input[type="file"]',
    ) as HTMLInputElement;
    await user.upload(fileInput, file);

    expect(await screen.findByText('foto.png')).toBeInTheDocument();

    const removeButton = screen.getByRole('button', { name: /remover/i });
    await user.click(removeButton);

    await waitFor(() => {
      expect(screen.queryByText('foto.png')).not.toBeInTheDocument();
    });
  });

  it('filters available requesters down to the selected organization once Cliente is chosen', async () => {
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u-1',
        email: 'admin@example.com',
        role: 'ADMIN',
        organizationId: null,
      },
    });
    const user = userEvent.setup();
    renderForm();
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith('/organizations', {
        params: { active: true },
      }),
    );
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/users'));

    const orgSearch = screen.getByLabelText('Cliente') as HTMLInputElement;
    await user.type(orgSearch, 'Acme');
    await waitFor(() => {
      expect(screen.getByText('Acme Corp')).toBeInTheDocument();
    });
    await user.click(screen.getByText('Acme Corp'));

    const reqSearch = screen.getByLabelText('Solicitante') as HTMLInputElement;
    await user.type(reqSearch, 'A');
    // Alice belongs to org-1 (the selected organization); Bob (org-2) should
    // be filtered out of the dropdown results.
    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });
    expect(screen.queryByText('Bob')).not.toBeInTheDocument();
  });

  it('lets the user search and attach a parent ticket', async () => {
    const user = userEvent.setup();
    renderForm();
    // GH-444 NEW-06: a lista do pai deixou de carregar a fila inteira; consulta paginada no servidor.
    await waitFor(() =>
      expect(api.get).toHaveBeenCalledWith(
        '/tickets',
        expect.objectContaining({
          params: expect.objectContaining({ limit: '20' }),
        }),
      ),
    );

    const parentSearch = screen.getByPlaceholderText(
      /buscar ticket existente/i,
    ) as HTMLInputElement;
    await user.type(parentSearch, 'Issue');
    await waitFor(() => {
      expect(screen.getByText(/issue original/i)).toBeInTheDocument();
    });
  });

  it('hides inactive, closed and internal desks from the Mesa options', async () => {
    mockApiGet({
      serviceDesks: [
        { id: 'sd-ok', name: 'Mesa aberta' },
        { id: 'sd-off', name: 'Mesa inativa', active: false },
        { id: 'sd-closed', name: 'Mesa fechada', acceptingNewTickets: false },
        { id: 'sd-int', name: 'Mesa interna', internalUse: true },
      ],
    });
    useAuthStore.setState({
      token: 'tok',
      user: {
        sub: 'u-1',
        email: 'client@example.com',
        role: 'CLIENT',
        organizationId: 'org-1',
      },
    });
    renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    const mesa = screen.getByLabelText(/^mesa/i, { selector: 'select' });
    await waitFor(() => {
      expect(
        within(mesa).getByRole('option', { name: 'Mesa aberta', hidden: true }),
      ).toBeInTheDocument();
    });
    expect(
      within(mesa).queryByRole('option', {
        name: 'Mesa inativa',
        hidden: true,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(mesa).queryByRole('option', {
        name: 'Mesa fechada',
        hidden: true,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(mesa).queryByRole('option', {
        name: 'Mesa interna',
        hidden: true,
      }),
    ).not.toBeInTheDocument();
  });

  it('warns and blocks submit when the desk requires attachments', async () => {
    mockApiGet({
      serviceDesks: [
        {
          id: 'sd-1',
          name: 'Suporte N1',
          requireAttachments: true,
        },
      ],
    });
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    await fillRequiredFields(user);
    expect(
      screen.getByText(/anexos \(obrigatório nesta mesa\)/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /abrir chamado/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('DMTE-485 AC-12: mesa com catalogRequiredOnOpen não mostra aviso nem bloqueia o envio', async () => {
    mockApiGet({
      serviceDesks: [
        { id: 'sd-1', name: 'Suporte N1', catalogRequiredOnOpen: true },
      ],
    });
    const user = userEvent.setup();
    const { onSubmit } = renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/service-desks'));

    await fillRequiredFields(user);
    expect(
      screen.queryByText(/exige um item do catálogo/i),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /abrir chamado/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('lets the user add followers via the multi-select', async () => {
    const user = userEvent.setup();
    renderForm();
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/users'));

    const followersField = screen.getByPlaceholderText(/adicionar seguidores/i);
    await user.click(followersField);
    await waitFor(() => {
      expect(screen.getByText('Alice')).toBeInTheDocument();
    });
    await user.click(screen.getByText('Alice'));

    // Picking a follower renders it as a selected chip/tag in the control.
    const followersContainer = followersField.closest('div') as HTMLElement;
    expect(within(followersContainer).getByText('Alice')).toBeInTheDocument();
  });
});

describe('GH-444 (F3-12): TicketForm', () => {
  const requireAttachmentsDesk = [
    { id: 'sd-1', name: 'Suporte N1', requireAttachments: true },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: null, user: null });
    mockApiGet();
  });

  describe('NEW-03: mesa que exige anexo', () => {
    it('sem arquivo mostra o erro inline junto ao upload, avisa por alert e não envia', async () => {
      mockApiGet({ serviceDesks: requireAttachmentsDesk });
      const user = userEvent.setup();
      const { onSubmit } = renderForm();
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith('/service-desks'),
      );
      await fillRequiredFields(user);

      await user.click(screen.getByRole('button', { name: /abrir chamado/i }));

      await waitFor(() => {
        expect(
          screen.queryByText(/anexe ao menos um arquivo/i),
        ).toBeInTheDocument();
      });
      expect(screen.getByRole('alert')).toHaveTextContent(
        /anexe ao menos um arquivo/i,
      );
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('move o foco para o upload ao bloquear o envio', async () => {
      mockApiGet({ serviceDesks: requireAttachmentsDesk });
      const user = userEvent.setup();
      renderForm();
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith('/service-desks'),
      );
      await fillRequiredFields(user);

      await user.click(screen.getByRole('button', { name: /abrir chamado/i }));

      await waitFor(() => {
        const upload = screen
          .getByText(/anexos \(obrigatório nesta mesa\)/i)
          .closest('[data-testid="ticket-attachments"]');
        expect(document.activeElement).toBe(upload);
      });
    });

    it('"Salvar e criar novo" também bloqueia e mostra o erro', async () => {
      mockApiGet({ serviceDesks: requireAttachmentsDesk });
      const user = userEvent.setup();
      const { onSubmit } = renderForm();
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith('/service-desks'),
      );
      await fillRequiredFields(user);

      await user.click(
        screen.getByRole('button', { name: /salvar e criar novo/i }),
      );

      await waitFor(() => {
        expect(
          screen.queryByText(/anexe ao menos um arquivo/i),
        ).toBeInTheDocument();
      });
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('anexar um arquivo limpa o erro e libera o envio', async () => {
      mockApiGet({ serviceDesks: requireAttachmentsDesk });
      const user = userEvent.setup();
      const { onSubmit } = renderForm();
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith('/service-desks'),
      );
      await fillRequiredFields(user);
      await user.click(screen.getByRole('button', { name: /abrir chamado/i }));
      await waitFor(() => {
        expect(
          screen.queryByText(/anexe ao menos um arquivo/i),
        ).toBeInTheDocument();
      });

      const input = document.querySelector(
        'input[type="file"]',
      ) as HTMLInputElement;
      await user.upload(
        input,
        new File(['x'], 'evidencia.png', { type: 'image/png' }),
      );
      expect(
        screen.queryByText(/anexe ao menos um arquivo/i),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /abrir chamado/i }));
      await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    });
  });

  describe('NEW-06: Ticket Pai', () => {
    const page = {
      data: [
        {
          id: '3f2a9c1e-aaaa-bbbb-cccc-111122223333',
          protocol: 'AP-000042',
          title: 'Impressora parada',
        },
      ],
      meta: { total: 1, page: 1, limit: 20, totalPages: 1 },
    };

    it('mostra "#protocolo - título" em vez do pedaço de UUID', async () => {
      mockApiGet({ tickets: page });
      const user = userEvent.setup();
      renderForm();

      await user.click(screen.getByPlaceholderText(/buscar ticket existente/i));

      await waitFor(() => {
        expect(
          screen.queryByText('#AP-000042 - Impressora parada'),
        ).toBeInTheDocument();
      });
      expect(screen.queryByText(/^3f2a9c1e - /)).not.toBeInTheDocument();
    });

    it('busca no servidor pelo texto digitado (protocolo ou título)', async () => {
      mockApiGet({ tickets: page });
      const user = userEvent.setup();
      renderForm();

      await user.type(
        screen.getByPlaceholderText(/buscar ticket existente/i),
        'AP-0000',
      );

      await waitFor(() => {
        expect(api.get).toHaveBeenCalledWith(
          '/tickets',
          expect.objectContaining({
            params: expect.objectContaining({ search: 'AP-0000' }),
          }),
        );
      });
    });

    it('mantém o pai escolhido no campo quando a busca seguinte não o devolve', async () => {
      mockApiGet({ tickets: page });
      const user = userEvent.setup();
      renderForm();
      await user.click(screen.getByPlaceholderText(/buscar ticket existente/i));
      await waitFor(() => {
        expect(
          screen.queryByText('#AP-000042 - Impressora parada'),
        ).toBeInTheDocument();
      });
      await user.click(screen.getByText('#AP-000042 - Impressora parada'));

      mockApiGet({
        tickets: {
          data: [],
          meta: { total: 0, page: 1, limit: 20, totalPages: 0 },
        },
      });
      await user.click(screen.getByPlaceholderText(/buscar ticket existente/i));
      await user.type(
        screen.getByPlaceholderText(/buscar ticket existente/i),
        'zzz',
      );
      await user.click(document.body);

      await waitFor(() => {
        expect(
          screen.getByPlaceholderText(/buscar ticket existente/i),
        ).toHaveValue('#AP-000042 - Impressora parada');
      });
    });
  });

  describe('NEW-11: formulário alterado', () => {
    it('avisa o pai quando o formulário passa a ter alterações', async () => {
      const onDirtyChange = vi.fn();
      const user = userEvent.setup();
      renderForm({ onDirtyChange } as never);
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith('/service-desks'),
      );

      await user.type(screen.getByLabelText(/título \(assunto\)/i), 'Algo');

      await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
    });

    it('com o catálogo preenchendo o título, o formulário começa sem alterações', async () => {
      const onDirtyChange = vi.fn();
      renderForm({
        onDirtyChange,
        catalogOverride: {
          id: 'item-1',
          title: 'Troca de Teclado',
          description: null,
          icon: null,
          defaultServiceDeskId: 'sd-1',
          defaultPriority: 'HIGH',
        },
      } as never);
      await waitFor(() =>
        expect(api.get).toHaveBeenCalledWith('/service-desks'),
      );

      expect(onDirtyChange).not.toHaveBeenCalledWith(true);
    });
  });
});
