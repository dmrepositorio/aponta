import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  render,
  screen,
  waitFor,
  fireEvent,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../lib/api';
import { useAuthStore } from '../../stores/authStore';
import { brasiliaDateString } from '../../lib/brasiliaTime';
import {
  TicketWorklogs,
  formatWorklogMinutes,
  formatAttendanceType,
  formatWorklogValue,
} from './TicketWorklogs';

vi.mock('../../lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../ds', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../ds')>();
  return {
    ...actual,
    EzRichText: ({
      testId,
      value,
      onChange,
      onUploadImage,
      spellCheck = true,
      lang = 'pt-BR',
    }: {
      testId?: string;
      value?: string;
      onChange?: (html: string) => void;
      onUploadImage?: (file: File) => Promise<string>;
      spellCheck?: boolean;
      lang?: string;
    }) => (
      <textarea
        data-testid={testId}
        value={value ?? ''}
        spellCheck={spellCheck}
        lang={lang}
        autoCorrect="on"
        onChange={(e) => onChange?.(e.target.value)}
        onPaste={async (e) => {
          const items = e.clipboardData?.items;
          if (!items || !onUploadImage) return;
          const imageItem = Array.from(items).find((item) =>
            item.type.startsWith('image/'),
          );
          if (!imageItem) return;
          const file = imageItem.getAsFile();
          if (!file) return;
          e.preventDefault();
          const url = await onUploadImage(file);
          onChange?.(`${value ?? ''}<img src="${url}" alt="${file.name}">`);
        }}
      />
    ),
  };
});

const mockWorklogs = [
  {
    id: 'wl-1',
    description: 'Diagnóstico e análise',
    minutes: 60,
    startTime: '2026-10-12T08:00:00.000Z',
    endTime: '2026-10-12T09:00:00.000Z',
    attendanceType: 'REMOTE',
    billable: true,
    valuationType: 'CONTRACT',
    value: 100,
    ticketId: 't-1',
    authorId: 'u-1',
    createdAt: '2026-10-12T01:00:00.000Z',
    author: { id: 'u-1', name: 'Técnico Silva', email: 'silva@aponta.com' },
  },
  {
    id: 'wl-2',
    description: 'Reunião interna sobre escopo',
    minutes: 30,
    startTime: '2026-10-12T14:00:00.000Z',
    endTime: '2026-10-12T14:30:00.000Z',
    attendanceType: 'ON_SITE',
    billable: false,
    valuationType: 'GUARANTEE',
    value: 0,
    ticketId: 't-1',
    authorId: 'u-2',
    createdAt: '2026-10-12T02:00:00.000Z',
    author: { id: 'u-2', name: 'Gestor Santos', email: 'santos@aponta.com' },
  },
];

const todayStr = () => brasiliaDateString();

type PreRow = {
  contractId?: string;
  id: string;
  beginning: string;
  ending: string | null;
  initTime: string;
  endTime: string | null;
  ticketId: string;
  authorId: string;
  createdAt: string;
  author: { id: string; name: string; email: string };
  pausedAt?: string | null;
  pausedMs?: number;
  lockedReason?: 'LIMIT' | 'PAUSE_EXPIRED' | 'WINDOW_CLOSED' | null;
};

let currentWorklogs: unknown[] = [];
let preStore: PreRow[] = [];
let currentPermissions: string[] = [];

// DMTE-464: null = segue o role (ADMIN vê valor), como o servidor fazia antes.
let viewTicketValues: boolean | null = null;

// DMTE-462 T1: quem pode digitar hora inicial e final (padrão do harness: pode).
let editWorklogStartTime = true;

function installApiStubs() {
  vi.mocked(api.get).mockImplementation((url: string) => {
    const path = String(url);
    if (path === '/auth/me') {
      const role = useAuthStore.getState().user?.role;
      return Promise.resolve({
        data: {
          id: 'u-1',
          isAdmin: role === 'ADMIN',
          permissions: currentPermissions,
          canViewTicketValues: viewTicketValues ?? role === 'ADMIN',
          canEditWorklogStartTime: editWorklogStartTime,
        },
      });
    }
    if (path.includes('/pre-appointments')) {
      return Promise.resolve({ data: [...preStore] });
    }
    if (path.includes('/users/agents')) {
      return Promise.resolve({ data: [] });
    }
    if (path.includes('/worklog-contracts')) {
      return Promise.resolve({
        data: [
          {
            id: 'contract-1',
            name: 'Suporte',
            type: 'HOURS_LIMIT',
            active: true,
            organizationId: 'org-1',
            createdAt: '2026-01-01',
          },
        ],
      });
    }
    return Promise.resolve({ data: currentWorklogs });
  });
  vi.mocked(api.post).mockImplementation((url: string, body?: unknown) => {
    const control = String(url).match(
      /\/pre-appointments\/([^/]+)\/(pause|resume)$/,
    );
    if (control) {
      const now = new Date().toISOString();
      preStore = preStore.map((row) =>
        row.id !== control[1]
          ? row
          : control[2] === 'pause'
            ? { ...row, pausedAt: now }
            : {
                ...row,
                pausedAt: null,
                pausedMs:
                  (row.pausedMs ?? 0) +
                  (row.pausedAt
                    ? Date.now() - new Date(row.pausedAt).getTime()
                    : 0),
              },
      );
      return Promise.resolve({
        data: preStore.find((row) => row.id === control[1]),
      });
    }
    if (String(url).includes('/pre-appointments')) {
      const input = (body || {}) as { beginning?: string; initTime?: string };
      const beginning = input.beginning || new Date().toISOString();
      const created: PreRow = {
        id: `pre-${preStore.length + 1}-${beginning}`,
        beginning,
        ending: null,
        initTime: input.initTime || '00:00',
        endTime: null,
        ticketId: 't-1',
        authorId: 'u-1',
        createdAt: beginning,
        author: { id: 'u-1', name: 'user', email: 'user@aponta.com' },
      };
      preStore = [created, ...preStore];
      return Promise.resolve({ data: created });
    }
    return Promise.resolve({ data: { id: 'wl-new' } });
  });
  vi.mocked(api.patch).mockImplementation((url: string, body?: unknown) => {
    const match = String(url).match(/\/pre-appointments\/([^/]+)$/);
    if (match) {
      const input = (body || {}) as { ending?: string; endTime?: string };
      preStore = preStore.map((row) =>
        row.id === match[1]
          ? {
              ...row,
              ending: input.ending || new Date().toISOString(),
              endTime: input.endTime || '00:00',
            }
          : row,
      );
      return Promise.resolve({
        data: preStore.find((row) => row.id === match[1]),
      });
    }
    return Promise.resolve({ data: {} });
  });
  vi.mocked(api.delete).mockImplementation((url: string) => {
    const match = String(url).match(/\/pre-appointments\/([^/]+)$/);
    if (match) {
      preStore = preStore.filter((row) => row.id !== match[1]);
      return Promise.resolve({ data: { id: match[1] } });
    }
    return Promise.resolve({ data: { id: 'wl-1' } });
  });
}

function renderComponent(
  ticketId = 't-1',
  defaultModalOpen = true,
  props = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TicketWorklogs
        ticketId={ticketId}
        defaultModalOpen={defaultModalOpen}
        {...props}
      />
    </QueryClientProvider>,
  );
}

function loginAs(role: 'ADMIN' | 'AGENT' | 'CLIENT', id = 'u-1') {
  useAuthStore.setState({
    token: 'fake-token',
    user: {
      sub: id,
      email: 'user@aponta.com',
      role,
    },
  });
}

describe('TicketWorklogs', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    localStorage.clear();
    currentWorklogs = [];
    preStore = [];
    viewTicketValues = null;
    editWorklogStartTime = true;
    currentPermissions = [];
    installApiStubs();
    useAuthStore.setState({ token: null, user: null });
  });

  it('formatWorklogMinutes formats minutes into human readable text', () => {
    expect(formatWorklogMinutes(30)).toBe('30 min');
    expect(formatWorklogMinutes(60)).toBe('1h');
    expect(formatWorklogMinutes(90)).toBe('1h 30m');
    expect(formatWorklogMinutes(125)).toBe('2h 5m');
  });

  it('formatAttendanceType translates the attendance type enum', () => {
    expect(formatAttendanceType('REMOTE')).toBe('Remoto');
    expect(formatAttendanceType('ON_SITE')).toBe('Presencial');
  });

  it('formatWorklogValue formats a monetary value or a dash when null', () => {
    expect(formatWorklogValue(100)).toBe('R$ 100,00');
    expect(formatWorklogValue(0)).toBe('R$ 0,00');
    expect(formatWorklogValue(null)).toBe('—');
  });

  it('renders worklogs list and summary header correctly', async () => {
    loginAs('ADMIN', 'u-1');
    currentWorklogs = mockWorklogs;

    renderComponent();

    expect(screen.getByTestId('ticket-worklogs-section')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('worklog-item-wl-1')).toBeInTheDocument();
      expect(screen.getByTestId('worklog-item-wl-2')).toBeInTheDocument();
    });

    expect(screen.queryByText('Diagnóstico e análise')).not.toBeInTheDocument();
    expect(screen.getAllByText('1h 30m').length).toBeGreaterThan(0);
    expect(screen.getByText('Faturável')).toBeInTheDocument();
    expect(screen.getByText('Não Faturável')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-1')).getByText('Remoto'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-2')).getByText('Presencial'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-1')).getByText('R$ 100,00'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-1')).getByText('(Contrato)'),
    ).toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-2')).getByText('(Garantia)'),
    ).toBeInTheDocument();
  });

  it('renders empty state when no worklogs exist', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    renderComponent();

    await waitFor(() => {
      expect(
        screen.getByText(
          'Nenhum apontamento de horas registrado neste chamado até o momento.',
        ),
      ).toBeInTheDocument();
    });
  });

  it('uses the DS EzComboBox (Storybook) for every worklog selector', async () => {
    loginAs('AGENT', 'u-1');
    currentPermissions = ['LAUNCH_WORKLOG_GUARANTEE'];
    currentWorklogs = [];

    renderComponent();

    const valuation = await screen.findByTestId(
      'worklog-valuation-type-select',
    );
    const attendance = screen.getByTestId('worklog-attendance-type-select');
    const nextStage = screen.getByTestId('worklog-next-stage-select');

    expect(attendance.tagName).toBe('SELECT');
    expect(nextStage.tagName).toBe('SELECT');
    expect(valuation.tagName).toBe('SELECT');
    expect(attendance.parentElement).toHaveClass('rounded-[12px]');
    expect(nextStage.parentElement).toHaveClass('rounded-[12px]');
    expect(valuation.parentElement).toHaveClass('rounded-[12px]');
    expect(
      screen.getByLabelText(/Tipo de Valorização/, { selector: 'select' }),
    ).toBe(valuation);
    expect(
      screen.getByLabelText(/Próximo Estágio/, { selector: 'select' }),
    ).toBe(nextStage);
    expect(
      screen.getByLabelText(/Deslocamento/, { selector: 'select' }),
    ).toBeDisabled();
  });

  it('allows filling the form and submitting a new worklog', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        id: 'wl-new',
        description: 'Implementação de feature',
        minutes: 45,
        billable: true,
        author: { id: 'u-1', name: 'Usuário Teste' },
      },
    });

    const user = userEvent.setup();
    renderComponent();

    const descInput = screen.getByTestId('worklog-description-input');
    await user.type(descInput, 'Implementação de feature');

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/tickets/t-1/worklogs', {
        startTime: `${todayStr()}T11:00:00.000Z`,
        endTime: `${todayStr()}T11:30:00.000Z`,
        attendanceType: 'REMOTE',
        description: 'Implementação de feature',
        billable: true,
        contractId: 'contract-1',
        valuationType: 'CONTRACT',
      });
    });
  });

  it('issue 732: anexa arquivos no formulário e envia os ids junto do apontamento', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    const uploaded = {
      id: 'att-1',
      originalName: 'laudo.pdf',
      mimeType: 'application/pdf',
      fileUrl: '/uploads/laudo.pdf',
    };
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: uploaded })
      .mockResolvedValueOnce({ data: { id: 'wl-new' } });

    const user = userEvent.setup();
    renderComponent();

    await user.upload(
      screen.getByTestId('worklog-attachment-input'),
      new File(['x'], 'laudo.pdf', { type: 'application/pdf' }),
    );
    expect(await screen.findByText('laudo.pdf')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith(
      '/tickets/t-1/attachments',
      expect.any(FormData),
    );

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Anexei o laudo',
    );
    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ attachmentIds: ['att-1'] }),
      );
    });
  });

  it('issue 732: recusa arquivo acima de 25 MB sem enviar e permite remover um anexo', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        id: 'att-2',
        originalName: 'foto.png',
        mimeType: 'image/png',
        fileUrl: '/uploads/foto.png',
      },
    });

    const user = userEvent.setup();
    renderComponent();
    const input = screen.getByTestId('worklog-attachment-input');

    const big = new File(['x'], 'enorme.zip', { type: 'application/zip' });
    Object.defineProperty(big, 'size', { value: 25 * 1024 * 1024 + 1 });
    await user.upload(input, big);
    expect(
      await screen.findByText(/"enorme.zip" passa do limite de 25 MB/),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();

    await user.upload(
      input,
      new File(['x'], 'foto.png', { type: 'image/png' }),
    );
    await user.click(
      await screen.findByRole('button', { name: 'Remover anexo foto.png' }),
    );
    await waitFor(() =>
      expect(api.delete).toHaveBeenCalledWith('/tickets/t-1/attachments/att-2'),
    );
    expect(screen.queryByText('foto.png')).not.toBeInTheDocument();
  });

  it('issue 732: mostra os anexos do apontamento salvo, com link para abrir', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [
      {
        ...mockWorklogs[0],
        attachments: [
          {
            id: 'att-9',
            originalName: 'relatorio.pdf',
            mimeType: 'application/pdf',
            fileUrl: '/uploads/relatorio.pdf',
          },
        ],
      },
    ];

    const user = userEvent.setup();
    renderComponent('t-1', false);
    await user.click(await screen.findByTestId('worklog-expand-all-btn'));

    const link = within(screen.getByTestId('worklog-detail-wl-1')).getByRole(
      'link',
      { name: 'relatorio.pdf' },
    );
    expect(link).toHaveAttribute('href', '/uploads/relatorio.pdf');
  });

  it('allows choosing attendance type and a custom time range, sending them on submit', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        id: 'wl-new',
        description: 'Visita técnica',
        minutes: 120,
        billable: true,
        author: { id: 'u-1', name: 'Usuário Teste' },
      },
    });

    const user = userEvent.setup();
    renderComponent();

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Visita técnica',
    );
    await user.selectOptions(
      screen.getByTestId('worklog-attendance-type-select'),
      'ON_SITE',
    );

    const startInput = screen.getByTestId(
      'worklog-start-time-input',
    ) as HTMLInputElement;
    fireEvent.change(startInput, { target: { value: '09:00' } });

    const endInput = screen.getByTestId(
      'worklog-end-time-input',
    ) as HTMLInputElement;
    fireEvent.change(endInput, { target: { value: '11:00' } });

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/tickets/t-1/worklogs', {
        startTime: `${todayStr()}T12:00:00.000Z`,
        endTime: `${todayStr()}T14:00:00.000Z`,
        attendanceType: 'ON_SITE',
        description: 'Visita técnica',
        billable: true,
        contractId: 'contract-1',
        valuationType: 'CONTRACT',
      });
    });
  });

  it('blocks submission when the end time is not after the start time', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent();

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Horário inválido',
    );
    fireEvent.change(screen.getByTestId('worklog-start-time-input'), {
      target: { value: '10:00' },
    });
    fireEvent.change(screen.getByTestId('worklog-end-time-input'), {
      target: { value: '09:00' },
    });

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(
        screen.getByText(
          'O horário de término deve ser posterior ao horário de início.',
        ),
      ).toBeInTheDocument();
    });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('quick chip buttons update the end time and the computed duration', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent();

    const endInput = screen.getByTestId(
      'worklog-end-time-input',
    ) as HTMLInputElement;
    expect(endInput.value).toBe('08:30');
    expect(screen.getByTestId('worklog-computed-duration')).toHaveTextContent(
      '30 min',
    );

    const chip1h = screen.getByRole('button', { name: '1h' });
    await user.click(chip1h);
    expect(endInput.value).toBe('09:00');
    expect(screen.getByTestId('worklog-computed-duration')).toHaveTextContent(
      '1h',
    );

    const chipExtend = screen.getByRole('button', { name: '+15m' });
    await user.click(chipExtend);
    expect(endInput.value).toBe('09:15');
    expect(screen.getByTestId('worklog-computed-duration')).toHaveTextContent(
      '1h 15m',
    );
  });

  it('sends valuationType MANUAL with the entered value', async () => {
    loginAs('ADMIN', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'wl-new' } });

    const user = userEvent.setup();
    renderComponent();

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Ajuste pontual',
    );
    await user.selectOptions(
      screen.getByTestId('worklog-valuation-type-select'),
      'MANUAL',
    );

    const valueInput = screen.getByTestId('worklog-manual-value-input');
    await user.type(valueInput, '250');

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ valuationType: 'MANUAL', value: 250 }),
      );
    });
  });

  it('blocks submission when valuationType is MANUAL without a value', async () => {
    loginAs('ADMIN', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent();

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Sem valor',
    );
    await user.selectOptions(
      screen.getByTestId('worklog-valuation-type-select'),
      'MANUAL',
    );

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(
        screen.getByText('Informe um valor manual válido.'),
      ).toBeInTheDocument();
    });
    expect(api.post).not.toHaveBeenCalled();
  });

  it('hides the valuation type from an agent without LAUNCH_WORKLOG_GUARANTEE and submits CONTRACT', async () => {
    loginAs('AGENT');
    currentWorklogs = mockWorklogs;
    renderComponent('t-1', true);
    await screen.findByTestId('worklog-item-wl-1');
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    expect(
      screen.queryByTestId('worklog-valuation-type-select'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/Tipo de Valorização/)).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-1')).queryByText(/Contrato ·/),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByTestId('worklog-item-wl-2')).queryByText('Garantia'),
    ).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Atividade realizada' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ valuationType: 'CONTRACT' }),
      ),
    );
  });

  it('does not leak the valuation type in the expanded row of an agent without the permission', async () => {
    loginAs('AGENT');
    currentWorklogs = mockWorklogs;
    renderComponent('t-1', true);
    await screen.findByTestId('worklog-item-wl-2');
    fireEvent.click(screen.getByTestId('worklog-expand-all-btn'));
    await screen.findAllByText('Detalhamento das atividades');
    expect(screen.queryByText(/Garantia/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Contrato:|Tipo:/)).not.toBeInTheDocument();
  });

  it('DMTE-479 AC-04: o envio de ADMIN sem a permissão não leva o valor manual do rascunho', async () => {
    loginAs('ADMIN');
    viewTicketValues = false;
    localStorage.setItem(
      'aponta_worklog_draft_t-1',
      JSON.stringify({
        valuationType: 'MANUAL',
        manualValue: '250',
        description: 'Rascunho anterior',
      }),
    );
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ valuationType: 'CONTRACT' }),
      ),
    );
    expect(vi.mocked(api.post).mock.calls[0][1]).not.toHaveProperty('value');
  });

  it('DMTE-479 AC-04: enquanto a permissão carrega, o rascunho MANUAL de ADMIN não vira CONTRACT em silêncio', async () => {
    loginAs('ADMIN');
    localStorage.setItem(
      'aponta_worklog_draft_t-1',
      JSON.stringify({
        valuationType: 'MANUAL',
        manualValue: '250',
        description: 'Rascunho anterior',
      }),
    );
    const base = vi.mocked(api.get).getMockImplementation()!;
    vi.mocked(api.get).mockImplementation((url: string) =>
      String(url).includes('/auth/me')
        ? new Promise<never>(() => undefined)
        : base(url),
    );
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    await waitFor(() =>
      expect(
        vi
          .mocked(api.get)
          .mock.calls.some(([u]) => String(u).includes('/auth/me')),
      ).toBe(true),
    );
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await screen.findByText('Informe um valor manual válido.');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('submits CONTRACT for an agent with a stale GUARANTEE draft when permissions never load', async () => {
    loginAs('AGENT');
    localStorage.setItem(
      'aponta_worklog_draft_t-1',
      JSON.stringify({
        valuationType: 'GUARANTEE',
        billable: false,
        bonusReason: 'Antigo',
        description: 'Rascunho antigo',
      }),
    );
    const base = vi.mocked(api.get).getMockImplementation()!;
    vi.mocked(api.get).mockImplementation((url: string) =>
      String(url).includes('/auth/me')
        ? Promise.reject(new Error('offline'))
        : base(url),
    );
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ valuationType: 'CONTRACT', billable: true }),
      ),
    );
    expect(vi.mocked(api.post).mock.calls[0][1]).not.toHaveProperty(
      'bonusReason',
    );
  });

  it('does not show the guarantee reason field for an agent with a stale GUARANTEE draft when permissions fail', async () => {
    loginAs('AGENT');
    localStorage.setItem(
      'aponta_worklog_draft_t-1',
      JSON.stringify({
        valuationType: 'GUARANTEE',
        billable: false,
        bonusReason: 'Antigo',
        description: 'Rascunho antigo',
      }),
    );
    const base = vi.mocked(api.get).getMockImplementation()!;
    vi.mocked(api.get).mockImplementation((url: string) =>
      String(url).includes('/auth/me')
        ? Promise.reject(new Error('offline'))
        : base(url),
    );
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    await waitFor(() =>
      expect(
        vi
          .mocked(api.get)
          .mock.calls.some(([u]) => String(u).includes('/auth/me')),
      ).toBe(true),
    );
    expect(
      screen.queryByLabelText(/Motivo da garantia ou bonificação/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('worklog-valuation-type-select'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('worklog-billable-checkbox')).toBeChecked();
  });

  it('keeps a GUARANTEE draft for an agent who has the permission once it loads', async () => {
    loginAs('AGENT');
    currentPermissions = ['LAUNCH_WORKLOG_GUARANTEE'];
    localStorage.setItem(
      'aponta_worklog_draft_t-1',
      JSON.stringify({
        valuationType: 'GUARANTEE',
        billable: false,
        bonusReason: 'Retrabalho',
        description: 'Rascunho',
      }),
    );
    renderComponent('t-1', true);
    expect(
      await screen.findByTestId('worklog-valuation-type-select'),
    ).toHaveValue('GUARANTEE');
    expect(
      screen.getByLabelText(/Motivo da garantia ou bonificação/),
    ).toHaveValue('Retrabalho');
  });

  it('shows the valuation type and the Garantia option to an agent with LAUNCH_WORKLOG_GUARANTEE', async () => {
    loginAs('AGENT');
    currentPermissions = ['LAUNCH_WORKLOG_GUARANTEE'];
    renderComponent('t-1', true);
    expect(
      await screen.findByTestId('worklog-valuation-type-select'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('option', { name: 'Garantia', hidden: true }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: 'Valor manual', hidden: true }),
    ).not.toBeInTheDocument();
  });

  it('unchecks billable automatically when GUARANTEE is selected', async () => {
    loginAs('AGENT', 'u-1');
    currentPermissions = ['LAUNCH_WORKLOG_GUARANTEE'];
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent();

    await screen.findByTestId('worklog-valuation-type-select');
    const billableCheckbox = screen.getByTestId(
      'worklog-billable-checkbox',
    ) as HTMLInputElement;
    expect(billableCheckbox.checked).toBe(true);

    await user.selectOptions(
      screen.getByTestId('worklog-valuation-type-select'),
      'GUARANTEE',
    );
    expect(billableCheckbox.checked).toBe(false);
  });

  const mockNextStages = [
    { id: 'stage-n2', name: 'N2', isFinal: false, position: 1 },
    { id: 'stage-closed', name: 'Fechado', isFinal: true, position: 2 },
  ];

  it('sends nextStageId when a next stage is chosen', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'wl-new' } });

    const user = userEvent.setup();
    renderComponent('t-1', true, { nextStages: mockNextStages });

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Resolvido no atendimento',
    );
    await user.selectOptions(
      screen.getByTestId('worklog-next-stage-select'),
      'stage-n2',
    );

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ nextStageId: 'stage-n2' }),
      );
    });
  });

  it('does not send nextStageId when "Não alterar" stays selected', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'wl-new' } });

    renderComponent('t-1', true, { nextStages: mockNextStages });
    await userEvent
      .setup()
      .type(
        screen.getByTestId('worklog-description-input'),
        'Sem mudança de estágio',
      );
    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      const callArgs = vi.mocked(api.post).mock.calls[0][1] as Record<
        string,
        unknown
      >;
      expect(callArgs).not.toHaveProperty('nextStageId');
    });
  });

  it('sends sendAsReply when the checkbox is checked', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'wl-new' } });

    const user = userEvent.setup();
    renderComponent();

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Resposta ao cliente',
    );
    await user.click(screen.getByTestId('worklog-send-as-reply-checkbox'));

    fireEvent.submit(screen.getByTestId('worklog-form'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ sendAsReply: true }),
      );
    });
  });

  it('renders TiFlux-parity action buttons and checkbox text', () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    renderComponent();

    expect(
      screen.getByText('Enviar apontamento também como resposta'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Salvar e fechar ticket' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Salvar e criar novo apontamento' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument();
  });

  it('submits with the final next stage when "Salvar e fechar ticket" is clicked', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'wl-new' } });

    const user = userEvent.setup();
    renderComponent('t-1', true, { nextStages: mockNextStages });

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Encerrando chamado',
    );
    await user.click(screen.getByTestId('worklog-submit-close-button'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ nextStageId: 'stage-closed' }),
      );
    });
  });

  it('disables "Salvar e fechar ticket" when no reachable next stage closes the ticket', () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    renderComponent('t-1', true, {
      nextStages: [{ id: 'stage-n2', name: 'N2', isFinal: false, position: 1 }],
    });

    expect(screen.getByTestId('worklog-submit-close-button')).toBeDisabled();
  });

  it('submits and advances start time to previous end time when "Salvar e criar novo apontamento" is clicked', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'wl-new' } });

    const user = userEvent.setup();
    renderComponent();

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Primeira etapa',
    );
    await user.click(screen.getByTestId('worklog-submit-new-button'));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({ description: 'Primeira etapa' }),
      );
    });

    // Form resets description and sets start time to previous end time ('08:30')
    expect(screen.getByTestId('worklog-description-input')).toHaveValue('');
    expect(screen.getByTestId('worklog-start-time-input')).toHaveValue('08:30');
    expect(screen.getByTestId('worklog-end-time-input')).toHaveValue('09:00');
  });

  it('allows deleting own worklog when confirmed', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = mockWorklogs;
    vi.mocked(api.delete).mockResolvedValueOnce({ data: { id: 'wl-1' } });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    const user = userEvent.setup();
    renderComponent();

    await waitFor(() => {
      expect(
        screen.getByTestId('worklog-delete-button-wl-1'),
      ).toBeInTheDocument();
    });

    // wl-2 was created by u-2, so u-1 (AGENT) cannot delete it
    expect(
      screen.queryByTestId('worklog-delete-button-wl-2'),
    ).not.toBeInTheDocument();

    await user.click(screen.getByTestId('worklog-delete-button-wl-1'));

    expect(window.confirm).toHaveBeenCalled();
    expect(api.delete).toHaveBeenCalledWith('/tickets/t-1/worklogs/wl-1');
  });

  it('renders modal closed by default when defaultModalOpen is false and opens upon "+ Apontamento" click', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent('t-1', false);

    expect(screen.queryByTestId('worklog-form')).not.toBeInTheDocument();

    const openBtn = screen.getByTestId('open-worklog-modal-btn');
    await user.click(openBtn);

    expect(screen.getByTestId('worklog-form')).toBeInTheDocument();
  });

  it('handles activity timer start, pause, and stop to open apontamento modal', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent('t-1', false);

    expect(screen.getByTestId('worklog-timer-display')).toHaveTextContent(
      '00:00:00',
    );
    expect(screen.queryByTestId('worklog-form')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('worklog-timer-start-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('worklog-timer-pause-btn')).toBeInTheDocument();
    });
    expect(screen.getByTestId('worklog-timer-stop-btn')).toBeInTheDocument();

    await user.click(screen.getByTestId('worklog-timer-pause-btn'));
    expect(
      await screen.findByTestId('worklog-timer-resume-btn'),
    ).toBeInTheDocument();

    expect(screen.getByTestId('worklog-pre-appointments')).toBeInTheDocument();
    expect(screen.getByTestId('worklog-pre-end')).toHaveTextContent('--');

    await user.click(screen.getByTestId('worklog-timer-stop-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('worklog-pre-end')).not.toHaveTextContent('--');
    });
    expect(screen.queryByTestId('worklog-form')).not.toBeInTheDocument();
  });

  it('lists a Brasília pré-apontamento while the timer runs and converts it into the form', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-14T22:15:00.000Z'));

    try {
      renderComponent('t-1', false);
      fireEvent.click(screen.getByTestId('worklog-timer-start-btn'));

      await waitFor(() => {
        expect(
          screen.getByTestId('worklog-pre-appointments'),
        ).toBeInTheDocument();
      });
      expect(screen.getByTestId('worklog-pre-attendant')).toHaveTextContent(
        'user',
      );
      expect(screen.getByTestId('worklog-pre-date')).toHaveTextContent(
        '14/10/2026',
      );
      expect(screen.getByTestId('worklog-pre-start')).toHaveTextContent(
        '19:15',
      );
      expect(screen.getByTestId('worklog-pre-end')).toHaveTextContent('--');
      expect(screen.queryByTestId('worklog-form')).not.toBeInTheDocument();

      vi.setSystemTime(new Date('2026-10-14T22:45:00.000Z'));
      fireEvent.click(screen.getByTestId('worklog-timer-stop-btn'));

      await waitFor(() => {
        expect(screen.getByTestId('worklog-pre-end')).toHaveTextContent(
          '19:45',
        );
      });
      expect(screen.queryByTestId('worklog-form')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('worklog-pre-convert-btn'));
      expect(screen.getByTestId('worklog-form')).toBeInTheDocument();
      expect(screen.getByTestId('worklog-day-input')).toHaveValue('14/10/2026');
      expect(screen.getByTestId('worklog-start-time-input')).toHaveValue(
        '19:15',
      );
      expect(screen.getByTestId('worklog-end-time-input')).toHaveValue('19:45');
    } finally {
      vi.useRealTimers();
    }
  });

  it('appends a new pré-apontamento when starting again instead of overwriting', async () => {
    loginAs('AGENT', 'u-1');
    const user = userEvent.setup();
    renderComponent('t-1', false);

    await user.click(screen.getByTestId('worklog-timer-start-btn'));
    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        1,
      ),
    );

    await user.click(screen.getByTestId('worklog-timer-stop-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('worklog-pre-end')).not.toHaveTextContent('--'),
    );

    await user.click(screen.getByTestId('worklog-timer-start-btn'));
    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        2,
      ),
    );
    expect(screen.getAllByTestId('worklog-pre-end')[0]).toHaveTextContent('--');
    expect(screen.getAllByTestId('worklog-pre-end')[1]).not.toHaveTextContent(
      '--',
    );
  });
  it('converts stopped raw time with its original contract and source identifier', async () => {
    loginAs('AGENT', 'u-1');
    preStore = [
      {
        id: 'source-pre',
        contractId: 'contract-1',
        beginning: '2026-10-14T12:00:00Z',
        ending: '2026-10-14T13:00:00Z',
        initTime: '09:00',
        endTime: '10:00',
        ticketId: 't-1',
        authorId: 'u-1',
        createdAt: '2026-10-14T12:00:00Z',
        author: { id: 'u-1', name: 'Técnico', email: 'agent@example.com' },
      },
    ];
    renderComponent('t-1', false);
    fireEvent.click(await screen.findByTestId('worklog-pre-convert-btn'));
    expect(
      screen.getByLabelText('Contrato aplicável', { selector: 'select' }),
    ).toHaveValue('contract-1');
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Conversão de tempo preservado' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({
          contractId: 'contract-1',
          preAppointmentId: 'source-pre',
        }),
      ),
    );
    expect(api.delete).not.toHaveBeenCalled();
  });

  it('discards the running pré-apontamento from the timer cancel control', async () => {
    loginAs('AGENT', 'u-1');
    const user = userEvent.setup();
    renderComponent('t-1', false);

    await user.click(screen.getByTestId('worklog-timer-start-btn'));
    await waitFor(() =>
      expect(
        screen.getByTestId('worklog-pre-appointment-row'),
      ).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId('worklog-timer-cancel-btn'));
    await waitFor(() =>
      expect(
        screen.queryByTestId('worklog-pre-appointments'),
      ).not.toBeInTheDocument(),
    );
  });

  it('prefills + Apontamento from the running pré without opening from the table', async () => {
    loginAs('AGENT', 'u-1');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-14T22:15:00.000Z'));

    try {
      renderComponent('t-1', false);
      fireEvent.click(screen.getByTestId('worklog-timer-start-btn'));
      await waitFor(() =>
        expect(
          screen.getByTestId('worklog-pre-appointments'),
        ).toBeInTheDocument(),
      );

      fireEvent.click(screen.getByTestId('open-worklog-modal-btn'));
      expect(screen.getByTestId('worklog-form')).toBeInTheDocument();
      expect(screen.getByTestId('worklog-start-time-input')).toHaveValue(
        '19:15',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('pauses and resumes the running pré from the table row', async () => {
    loginAs('AGENT', 'u-1');
    const user = userEvent.setup();
    renderComponent('t-1', false);

    await user.click(screen.getByTestId('worklog-timer-start-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('worklog-pre-pause-btn')).toBeInTheDocument(),
    );

    await user.click(screen.getByTestId('worklog-pre-pause-btn'));
    expect(screen.getByTestId('worklog-pre-resume-btn')).toBeInTheDocument();

    await user.click(screen.getByTestId('worklog-pre-resume-btn'));
    expect(screen.getByTestId('worklog-pre-pause-btn')).toBeInTheDocument();
  });

  it('falls back to the author email local-part when the name is empty', async () => {
    loginAs('AGENT', 'u-1');
    preStore = [
      {
        id: 'pre-email',
        beginning: '2026-10-14T22:00:00.000Z',
        ending: '2026-10-14T22:10:00.000Z',
        initTime: '19:00',
        endTime: '19:10',
        ticketId: 't-1',
        authorId: 'u-9',
        createdAt: '2026-10-14T22:00:00.000Z',
        author: { id: 'u-9', name: '', email: 'joao.silva@aponta.com' },
      },
    ];

    renderComponent('t-1', false);

    await waitFor(() =>
      expect(screen.getByTestId('worklog-pre-attendant')).toHaveTextContent(
        'joao.silva',
      ),
    );
  });

  it('falls back to Técnico when author and session emails are empty', async () => {
    useAuthStore.setState({
      token: 'fake-token',
      user: { sub: 'u-1', email: '', role: 'AGENT' },
    });
    preStore = [
      {
        id: 'pre-anon',
        beginning: '2026-10-14T22:00:00.000Z',
        ending: '2026-10-14T22:10:00.000Z',
        initTime: '19:00',
        endTime: '19:10',
        ticketId: 't-1',
        authorId: 'u-9',
        createdAt: '2026-10-14T22:00:00.000Z',
        author: { id: 'u-9', name: '', email: '' },
      },
    ];

    renderComponent('t-1', false);

    await waitFor(() =>
      expect(screen.getByTestId('worklog-pre-attendant')).toHaveTextContent(
        'Técnico',
      ),
    );
  });

  it('prefills from derived timer times when initTime and endTime are blank', async () => {
    loginAs('AGENT', 'u-1');
    preStore = [
      {
        id: 'pre-blank',
        beginning: '2026-10-14T22:15:00.000Z',
        ending: '2026-10-14T22:45:00.000Z',
        initTime: '',
        endTime: '',
        ticketId: 't-1',
        authorId: 'u-1',
        createdAt: '2026-10-14T22:15:00.000Z',
        author: { id: 'u-1', name: 'user', email: 'user@aponta.com' },
      },
    ];

    renderComponent('t-1', false);

    await waitFor(() =>
      expect(screen.getByTestId('worklog-pre-convert-btn')).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByTestId('worklog-pre-convert-btn'));
    expect(screen.getByTestId('worklog-form')).toBeInTheDocument();
    expect(screen.getByTestId('worklog-start-time-input')).not.toHaveValue('');
    expect(screen.getByTestId('worklog-end-time-input')).not.toHaveValue('');
  });

  it('paginates the pré-apontamentos table when the list grows', async () => {
    loginAs('AGENT', 'u-1');
    const user = userEvent.setup();
    preStore = Array.from({ length: 6 }, (_, index) => ({
      id: `pre-seed-${index}`,
      beginning: `2026-10-14T22:0${index}:00.000Z`,
      ending: `2026-10-14T22:1${index}:00.000Z`,
      initTime: `19:0${index}`,
      endTime: `19:1${index}`,
      ticketId: 't-1',
      authorId: 'u-1',
      createdAt: `2026-10-14T22:0${index}:00.000Z`,
      author: { id: 'u-1', name: 'user', email: 'user@aponta.com' },
    }));

    renderComponent('t-1', false);

    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        5,
      ),
    );
    expect(screen.getByTestId('worklog-pre-pagination')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        1,
      ),
    );
  });

  it('clamps pagination back to the last page after deleting the only row on page 2', async () => {
    loginAs('AGENT', 'u-1');
    const user = userEvent.setup();
    preStore = Array.from({ length: 6 }, (_, index) => ({
      id: `pre-clamp-${index}`,
      beginning: `2026-10-14T22:0${index}:00.000Z`,
      ending: `2026-10-14T22:1${index}:00.000Z`,
      initTime: `19:0${index}`,
      endTime: `19:1${index}`,
      ticketId: 't-1',
      authorId: 'u-1',
      createdAt: `2026-10-14T22:0${index}:00.000Z`,
      author: { id: 'u-1', name: 'user', email: 'user@aponta.com' },
    }));

    renderComponent('t-1', false);

    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        5,
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Próxima página' }));
    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        1,
      ),
    );

    await user.click(screen.getByTestId('worklog-pre-delete-btn'));
    await waitFor(() =>
      expect(screen.getAllByTestId('worklog-pre-appointment-row')).toHaveLength(
        5,
      ),
    );
    expect(
      screen.queryByTestId('worklog-pre-pagination'),
    ).not.toBeInTheDocument();
  });

  it('renders modal with spellcheck and portuguese language attributes', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    renderComponent('t-1', true);

    const descInput = screen.getByTestId(
      'worklog-description-input',
    ) as HTMLTextAreaElement;
    expect(descInput.getAttribute('spellcheck')).toBe('true');
    expect(descInput.getAttribute('lang')).toBe('pt-BR');
    expect(descInput.getAttribute('autocorrect')).toBe('on');
    expect(screen.getByText(/Corretor ortográfico ativo/i)).toBeInTheDocument();
  });

  it('saves worklog draft in localStorage and restores it automatically', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    const { unmount } = renderComponent('t-draft-1', true);

    const descInput = screen.getByTestId('worklog-description-input');
    await user.type(descInput, 'Rascunho de análise técnica');

    // Verify localStorage has saved the draft
    await waitFor(() => {
      const saved = localStorage.getItem('aponta_worklog_draft_t-draft-1');
      expect(saved).not.toBeNull();
      expect(JSON.parse(saved!)).toMatchObject({
        description: 'Rascunho de análise técnica',
      });
    });

    unmount();

    // Re-mount component and verify draft is restored
    renderComponent('t-draft-1', true);
    expect(screen.getByTestId('worklog-draft-alert')).toBeInTheDocument();
    expect(screen.getByTestId('worklog-description-input')).toHaveValue(
      'Rascunho de análise técnica',
    );

    // Discard draft button clears the form and localStorage
    const clearBtn = screen.getByTestId('worklog-clear-draft-btn');
    await user.click(clearBtn);

    expect(screen.getByTestId('worklog-description-input')).toHaveValue('');
    expect(localStorage.getItem('aponta_worklog_draft_t-draft-1')).toBeNull();
  });

  it('handles pasting image screenshot, uploading attachment and inserting it inline', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        id: 'att-paste-1',
        fileUrl: 'https://cdn.aponta.com/screenshots/tela.png',
        originalName: 'evidencia_erro.png',
      },
    });

    renderComponent('t-1', true);

    const descInput = screen.getByTestId('worklog-description-input');
    fireEvent.change(descInput, {
      target: { value: 'Identificado erro na tela:' },
    });

    const file = new File(['fake-image-bytes'], 'screenshot.png', {
      type: 'image/png',
    });
    const clipboardData = {
      items: [
        {
          type: 'image/png',
          getAsFile: () => file,
        },
      ],
      types: ['Files'],
    };

    fireEvent.paste(descInput, { clipboardData });

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/attachments',
        expect.any(FormData),
      );
    });

    await waitFor(() => {
      expect(descInput).toHaveValue(
        'Identificado erro na tela:<img src="https://cdn.aponta.com/screenshots/tela.png" alt="screenshot.png">',
      );
    });
  });

  it('keeps filled fields after closing the modal with X and reopening', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    const user = userEvent.setup();
    renderComponent('t-1', true);

    await user.type(
      screen.getByTestId('worklog-description-input'),
      'Texto que não pode se perder',
    );
    await user.click(screen.getByLabelText('Fechar'));

    expect(screen.queryByTestId('worklog-form')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('open-worklog-modal-btn'));
    expect(screen.getByTestId('worklog-description-input')).toHaveValue(
      'Texto que não pode se perder',
    );
  });

  it('renders the apontamento modal at 5xl width', () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [];

    renderComponent('t-1', true);

    expect(screen.getByRole('dialog').className).toMatch(/max-w-5xl/);
  });

  it('expands and collapses activity details per row and in bulk', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = mockWorklogs;

    const user = userEvent.setup();
    renderComponent('t-1', false);

    await waitFor(() => {
      expect(screen.getByTestId('worklog-item-wl-1')).toBeInTheDocument();
    });

    expect(screen.queryByTestId('worklog-detail-wl-1')).not.toBeInTheDocument();

    await user.click(screen.getByTestId('worklog-expand-all-btn'));
    expect(screen.getByTestId('worklog-detail-wl-1')).toBeInTheDocument();
    expect(screen.getByText('Diagnóstico e análise')).toBeInTheDocument();
    const detail = screen.getByTestId('worklog-detail-wl-1');
    const label = within(detail).getByText('Detalhamento das atividades');
    expect(label).not.toHaveClass('uppercase');
    expect(label.parentElement).not.toHaveClass('border');
    const first = screen.getByTestId('worklog-item-wl-1');
    expect(first.dataset.stripe).toBeDefined();
    expect(detail.dataset.stripe).toBe(first.dataset.stripe);
    expect(screen.getByTestId('worklog-item-wl-2').dataset.stripe).not.toBe(
      first.dataset.stripe,
    );

    await user.click(screen.getByTestId('worklog-expand-all-btn'));
    expect(screen.queryByTestId('worklog-detail-wl-1')).not.toBeInTheDocument();
  });

  it('filtra dias de início fora do funil e combina o dia com o autor sem alterar a estimativa', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = [
      mockWorklogs[0],
      {
        ...mockWorklogs[1],
        timeConvention: 'UTC',
        startTime: '2026-10-12T02:30:00.000Z',
        endTime: '2026-10-12T03:00:00.000Z',
      },
    ];
    const user = userEvent.setup();
    renderComponent('t-1', false);
    await screen.findByTestId('worklog-item-wl-2');
    const days = within(
      screen.getByRole('group', { name: 'Dias do histórico' }),
    );
    expect(
      screen.queryByTestId('worklog-filter-popover'),
    ).not.toBeInTheDocument();
    const start = days.getByLabelText('Início');
    const end = days.getByLabelText('Fim');
    await user.type(start, '12102026');
    expect(screen.getByTestId('worklog-footer-hours')).toHaveTextContent('1h');
    await user.type(end, '11102026');
    expect(days.getByRole('alert')).toHaveTextContent('Fim');
    await user.clear(start);
    expect(days.queryByRole('alert')).toBeNull();
    expect(screen.getByTestId('worklog-footer-hours')).toHaveTextContent(
      '30 min',
    );
    await user.type(start, '11102026');
    expect(screen.queryByTestId('worklog-item-wl-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('worklog-footer-hours')).toHaveTextContent(
      '30 min',
    );
    await user.click(screen.getByTestId('worklog-filter-funnel-btn'));
    await user.selectOptions(
      screen.getByTestId('worklog-filter-author'),
      'u-1',
    );
    expect(screen.getByTestId('worklog-filter-empty')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(screen.getByTestId('worklog-footer-hours')).toHaveTextContent(
      '30 min',
    );
    await user.click(days.getByRole('button', { name: 'Limpar período' }));
    expect(screen.getByTestId('worklog-footer-hours')).toHaveTextContent(
      '1h 30m',
    );
  });

  it('orienta o intervalo invertido sem consultar contratos com horas inválidas', async () => {
    loginAs('AGENT');
    renderComponent('t-1', true);
    fireEvent.change(screen.getByTestId('worklog-end-time-input'), {
      target: { value: '08:30' },
    });
    vi.mocked(api.get).mockClear();
    fireEvent.change(screen.getByTestId('worklog-start-time-input'), {
      target: { value: '14:15' },
    });
    expect(
      screen.getByText('Informe um término depois do início.'),
    ).toBeVisible();
    expect(
      vi
        .mocked(api.get)
        .mock.calls.some(([path]) => path.includes('/worklog-contracts')),
    ).toBe(false);
    fireEvent.change(screen.getByTestId('worklog-end-time-input'), {
      target: { value: '15:15' },
    });
    expect(
      screen.queryByText('Informe um término depois do início.'),
    ).toBeNull();
    await waitFor(() =>
      expect(
        vi
          .mocked(api.get)
          .mock.calls.some(([path]) => path.includes('/worklog-contracts')),
      ).toBe(true),
    );
  });

  it('filters the history by attendant and attendance type via the funnel', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = mockWorklogs;

    const user = userEvent.setup();
    renderComponent('t-1', false);

    await waitFor(() => {
      expect(screen.getByTestId('worklog-item-wl-1')).toBeInTheDocument();
      expect(screen.getByTestId('worklog-item-wl-2')).toBeInTheDocument();
    });

    await user.click(screen.getByTestId('worklog-filter-funnel-btn'));
    const filterAuthor = screen.getByTestId('worklog-filter-author');
    expect(filterAuthor.parentElement).toHaveClass('rounded-[8px]');
    expect(
      screen.getByTestId('worklog-filter-attendance').parentElement,
    ).toHaveClass('rounded-[8px]');
    await user.selectOptions(filterAuthor, 'u-1');

    expect(screen.getByTestId('worklog-item-wl-1')).toBeInTheDocument();
    expect(screen.queryByTestId('worklog-item-wl-2')).not.toBeInTheDocument();

    await user.selectOptions(
      screen.getByTestId('worklog-filter-attendance'),
      'ON_SITE',
    );
    expect(screen.queryByTestId('worklog-item-wl-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('worklog-filter-empty')).toHaveTextContent(
      'Nenhum apontamento corresponde aos filtros selecionados.',
    );
  });

  it('DS-27b (issue 704): histórico e pré-apontamentos têm nome e ficam em regiões roláveis focáveis, com a borda e a fonte de antes', async () => {
    loginAs('AGENT', 'u-1');
    currentWorklogs = mockWorklogs;

    const user = userEvent.setup();
    renderComponent('t-1', false);
    await user.click(await screen.findByTestId('worklog-timer-start-btn'));
    await screen.findByTestId('worklog-pre-appointments');
    await screen.findByTestId('worklog-footer-hours');

    const historyTable = screen
      .getByTestId('worklog-footer-hours')
      .closest('table') as HTMLElement;
    const preTable = within(
      screen.getByTestId('worklog-pre-appointments'),
    ).getByRole('table');

    for (const [table, name, fontClass, radiusClass] of [
      [
        historyTable,
        'Apontamentos do chamado',
        'text-[13px]',
        'rounded-[var(--radius-control)]',
      ],
      [preTable, 'Pré-apontamentos', 'text-[12px]', 'rounded-[6px]'],
    ] as const) {
      expect(table).toHaveAccessibleName(name);
      expect(table).toHaveClass(fontClass);
      const scrollRegion = table.parentElement as HTMLElement;
      expect(scrollRegion).toHaveAttribute('role', 'region');
      expect(scrollRegion).toHaveAccessibleName(`${name} (rolagem horizontal)`);
      expect(scrollRegion).toHaveAttribute('tabindex', '0');
      expect(scrollRegion.parentElement).toHaveClass(
        'border',
        'border-gray-200',
        radiusClass,
      );
      expect(scrollRegion.parentElement).not.toHaveClass('rounded-[12px]');
    }
  });

  it('sorts worklogs by day and shows filtered totals in the footer', async () => {
    loginAs('ADMIN', 'u-1');
    currentWorklogs = mockWorklogs;

    const user = userEvent.setup();
    renderComponent('t-1', false);

    await waitFor(() => {
      expect(screen.getByTestId('worklog-footer-hours')).toHaveTextContent(
        '1h 30m',
      );
    });
    expect(screen.getByTestId('worklog-footer-value')).toHaveTextContent(
      'R$ 100,00',
    );

    const rowsBefore = screen
      .getAllByTestId(/worklog-item-/)
      .map((el) => el.getAttribute('data-testid'));
    await user.click(screen.getByTestId('worklog-sort-day-btn'));
    const rowsAfter = screen
      .getAllByTestId(/worklog-item-/)
      .map((el) => el.getAttribute('data-testid'));
    expect(rowsAfter).not.toEqual(rowsBefore);
  });
  it('hides monetary data and manual valuation for agents even with unmasked payloads', async () => {
    loginAs('AGENT');
    currentWorklogs = mockWorklogs;
    renderComponent('t-1', true);
    await screen.findByTestId('worklog-item-wl-1');
    expect(screen.queryByText('R$ 100,00')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('option', { name: 'Valor manual', hidden: true }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('worklog-footer-value'),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Valor')).not.toBeInTheDocument();
  });

  it('submits an explicit eligible contract and preserves it in the draft', async () => {
    loginAs('AGENT');
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    fireEvent.change(
      screen.getByLabelText('Contrato aplicável', { selector: 'select' }),
      { target: { value: 'contract-1' } },
    );
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Atividade realizada' },
    });
    await waitFor(() =>
      expect(
        JSON.parse(localStorage.getItem('aponta_worklog_draft_t-1') || '{}')
          .contractId,
      ).toBe('contract-1'),
    );
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({
          contractId: 'contract-1',
          valuationType: 'CONTRACT',
        }),
      ),
    );
  });

  it('keeps unknown contract values distinct from free coverage', async () => {
    loginAs('ADMIN');
    renderComponent('t-1', true);
    expect(
      screen.queryByDisplayValue('Incluso no contrato'),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByDisplayValue('A calcular ao salvar'),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('worklog-valuation-type-select'), {
      target: { value: 'GUARANTEE' },
    });
    expect(screen.getByTestId('worklog-billable-checkbox')).toBeDisabled();
    expect(screen.getByTestId('worklog-billable-checkbox')).not.toBeChecked();
    fireEvent.change(screen.getByTestId('worklog-valuation-type-select'), {
      target: { value: 'CONTRACT' },
    });
    expect(screen.getByTestId('worklog-billable-checkbox')).toBeChecked();
  });

  it('does not restore manual financial fields for an agent draft', async () => {
    loginAs('AGENT');
    localStorage.setItem(
      'aponta_worklog_draft_t-1',
      JSON.stringify({
        valuationType: 'MANUAL',
        manualValue: '250',
        description: 'Rascunho anterior',
      }),
    );
    renderComponent('t-1', true);
    await screen.findByTestId('worklog-description-input');
    expect(
      screen.queryByTestId('worklog-valuation-type-select'),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId('worklog-manual-value-input'),
    ).not.toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem('aponta_worklog_draft_t-1') || '{}')
        .manualValue,
    ).toBe('');
  });

  it('rejects negative manual amounts before calling the API', async () => {
    loginAs('ADMIN');
    renderComponent('t-1', true);
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Atividade realizada' },
    });
    await screen.findByRole('option', { name: 'Valor manual', hidden: true });
    fireEvent.change(screen.getByTestId('worklog-valuation-type-select'), {
      target: { value: 'MANUAL' },
    });
    fireEvent.change(screen.getByTestId('worklog-manual-value-input'), {
      target: { value: '-10' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    expect(
      await screen.findByText('Informe um valor manual válido.'),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('keeps unknown historical totals visible without inferring free values', async () => {
    loginAs('ADMIN');
    currentWorklogs = [{ ...mockWorklogs[0], value: null }];
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    fireEvent.change(
      screen.getByLabelText('Contrato aplicável', { selector: 'select' }),
      { target: { value: 'contract-1' } },
    );
    expect(await screen.findByTestId('worklog-footer-value')).toHaveTextContent(
      'Valor desconhecido',
    );
  });
  it('blocks every valuation mode when no commercial contract is eligible', async () => {
    loginAs('ADMIN');
    vi.mocked(api.get).mockImplementation(async () => ({ data: [] }));
    renderComponent('t-1', true);
    await screen.findByText(/Lançamento bloqueado: nenhum contrato elegível/);
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Atividade sem cobertura' },
    });
    for (const mode of ['CONTRACT', 'GUARANTEE', 'MANUAL', 'BONUS']) {
      fireEvent.change(screen.getByTestId('worklog-valuation-type-select'), {
        target: { value: mode },
      });
      fireEvent.submit(screen.getByTestId('worklog-form'));
      expect(
        await screen.findByText(
          /Lançamento bloqueado: selecione um contrato aprovado/,
        ),
      ).toBeInTheDocument();
    }
    expect(api.post).not.toHaveBeenCalled();
  });
  it('requires a bonus reason and records its eligible contract without quota consumption', async () => {
    loginAs('ADMIN');
    renderComponent('t-1', true);
    await screen.findByRole('option', { name: 'Suporte', hidden: true });
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Correção interna' },
    });
    fireEvent.change(screen.getByTestId('worklog-valuation-type-select'), {
      target: { value: 'BONUS' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    expect(
      await screen.findByText('Informe o motivo da garantia ou bonificação.'),
    ).toBeInTheDocument();
    fireEvent.change(
      screen.getByLabelText(/Motivo da garantia ou bonificação/),
      { target: { value: 'Retrabalho autorizado' } },
    );
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({
          contractId: 'contract-1',
          valuationType: 'BONUS',
          billable: false,
          bonusReason: 'Retrabalho autorizado',
        }),
      ),
    );
  });
  it('submits near-midnight Brasília work as true instants in the correct local cycle', async () => {
    loginAs('AGENT');
    renderComponent('t-1', true);
    fireEvent.change(screen.getByTestId('worklog-day-input'), {
      target: { value: '2026-10-31' },
    });
    fireEvent.change(screen.getByTestId('worklog-start-time-input'), {
      target: { value: '23:00' },
    });
    fireEvent.change(screen.getByTestId('worklog-end-time-input'), {
      target: { value: '23:30' },
    });
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Atividade noturna' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() =>
      expect(api.post).toHaveBeenCalledWith(
        '/tickets/t-1/worklogs',
        expect.objectContaining({
          startTime: '2026-11-01T02:00:00.000Z',
          endTime: '2026-11-01T02:30:00.000Z',
        }),
      ),
    );
  });
  it('renders marked UTC logs in Brasília while preserving naive-Z legacy wallclocks', async () => {
    loginAs('AGENT');
    currentWorklogs = [
      {
        ...mockWorklogs[0],
        timeConvention: 'UTC',
        startTime: '2026-11-01T02:00:00.000Z',
        endTime: '2026-11-01T02:30:00.000Z',
      },
      {
        ...mockWorklogs[1],
        startTime: '2026-10-31T23:00:00.000Z',
        endTime: '2026-10-31T23:30:00.000Z',
      },
    ];
    renderComponent('t-1', false);
    const marked = await screen.findByTestId('worklog-item-wl-1');
    const legacy = screen.getByTestId('worklog-item-wl-2');
    expect(marked).toHaveTextContent('31/10/2026 23:00 - 23:30');
    expect(legacy).toHaveTextContent('31/10/2026 23:00 - 23:30');
  });
  it.each([
    'worklog-day-input',
    'worklog-start-time-input',
    'worklog-end-time-input',
  ])('keeps incomplete %s editable and blocks submission', async (field) => {
    loginAs('AGENT');
    renderComponent('t-1', true);
    fireEvent.change(screen.getByTestId('worklog-description-input'), {
      target: { value: 'Atividade' },
    });
    fireEvent.change(screen.getByTestId(field), { target: { value: '' } });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    expect(
      await screen.findByText(
        'O horário de término deve ser posterior ao horário de início.',
      ),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
  });

  describe('valor por permissão (DMTE-464)', () => {
    const withValue = [{ ...mockWorklogs[0], valueCents: 10000 }];

    it('AC-05: ADMIN sem VIEW_TICKET_VALUES não vê campo, valor da linha nem total', async () => {
      viewTicketValues = false;
      currentWorklogs = withValue;
      loginAs('ADMIN');
      renderComponent();
      const item = await screen.findByTestId('worklog-item-wl-1');
      await screen.findByTestId('worklog-footer-hours');
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'));
      expect(within(item).queryByText('R$ 100,00')).not.toBeInTheDocument();
      expect(
        screen.queryByTestId('worklog-footer-value'),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Valor')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('option', { name: 'Valor manual', hidden: true }),
      ).not.toBeInTheDocument();
    });

    it('AC-05: agente com VIEW_TICKET_VALUES vê o valor da linha e o total', async () => {
      viewTicketValues = true;
      currentWorklogs = withValue;
      loginAs('AGENT');
      renderComponent();
      const item = await screen.findByTestId('worklog-item-wl-1');
      expect(await within(item).findByText('R$ 100,00')).toBeInTheDocument();
      expect(
        await screen.findByTestId('worklog-footer-value'),
      ).toHaveTextContent('R$ 100,00');
    });
  });

  describe('hora inicial por permissão (DMTE-462 T1)', () => {
    const stoppedPre: PreRow = {
      id: 'stopped-pre',
      contractId: 'contract-1',
      beginning: '2026-10-14T12:00:00Z',
      ending: '2026-10-14T13:00:00Z',
      initTime: '09:00',
      endTime: '10:00',
      ticketId: 't-1',
      authorId: 'u-1',
      createdAt: '2026-10-14T12:00:00Z',
      author: { id: 'u-1', name: 'Técnico', email: 'agent@example.com' },
    };

    it('T2: sem a permissão, o botão Apontamento segue ativo e o manual abre com início e fim editáveis (a agenda é validada no servidor)', async () => {
      editWorklogStartTime = false;
      loginAs('AGENT', 'u-1');
      renderComponent('t-1', false);
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'));
      const openBtn = screen.getByTestId('open-worklog-modal-btn');
      expect(openBtn).toBeEnabled();
      fireEvent.click(openBtn);
      expect(
        screen.getByTestId('worklog-start-time-input'),
      ).not.toHaveAttribute('readonly');
      expect(screen.getByTestId('worklog-end-time-input')).not.toHaveAttribute(
        'readonly',
      );
      expect(screen.getByRole('button', { name: '30m' })).toBeEnabled();
    });

    it('AC-04: sem a permissão, converter o cronômetro abre início e fim somente leitura', async () => {
      editWorklogStartTime = false;
      loginAs('AGENT', 'u-1');
      preStore = [stoppedPre];
      renderComponent('t-1', false);
      fireEvent.click(await screen.findByTestId('worklog-pre-convert-btn'));
      await waitFor(() =>
        expect(screen.getByTestId('worklog-start-time-input')).toHaveAttribute(
          'readonly',
        ),
      );
      expect(screen.getByTestId('worklog-end-time-input')).toHaveAttribute(
        'readonly',
      );
    });

    it('AC-04 (r2, achado do code-review): os atalhos de duração só ficam ativos com a permissão', async () => {
      loginAs('AGENT', 'u-1');
      preStore = [stoppedPre];
      editWorklogStartTime = false;
      const semPermissao = renderComponent('t-1', false);
      fireEvent.click(await screen.findByTestId('worklog-pre-convert-btn'));
      await waitFor(() =>
        expect(screen.getByRole('button', { name: '30m' })).toBeDisabled(),
      );
      expect(screen.getByRole('button', { name: '1h' })).toBeDisabled();
      expect(screen.getByRole('button', { name: '+15m' })).toBeDisabled();
      semPermissao.unmount();

      editWorklogStartTime = true;
      renderComponent('t-1', false);
      fireEvent.click(await screen.findByTestId('worklog-pre-convert-btn'));
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'));
      expect(screen.getByRole('button', { name: '30m' })).toBeEnabled();
      expect(screen.getByRole('button', { name: '1h' })).toBeEnabled();
      expect(screen.getByRole('button', { name: '+15m' })).toBeEnabled();
    });

    it('AC-04: com a permissão, o botão Apontamento abre o modal com início e fim editáveis', async () => {
      editWorklogStartTime = true;
      loginAs('AGENT', 'u-1');
      renderComponent('t-1', false);
      await waitFor(() => expect(api.get).toHaveBeenCalledWith('/auth/me'));
      const openBtn = screen.getByTestId('open-worklog-modal-btn');
      expect(openBtn).toBeEnabled();
      fireEvent.click(openBtn);
      expect(
        screen.getByTestId('worklog-start-time-input'),
      ).not.toHaveAttribute('readonly');
      expect(screen.getByTestId('worklog-end-time-input')).not.toHaveAttribute(
        'readonly',
      );
    });
  });
});
describe('TicketWorklogs: pausa no servidor e cronômetro travado (DMTE-462 T4)', () => {
  const NOW = new Date('2026-11-12T13:00:00.000Z');
  const row = (over: Partial<PreRow> = {}): PreRow => ({
    id: 'pre-1',
    contractId: 'contract-1',
    beginning: new Date(NOW.getTime() - 60 * 60_000).toISOString(),
    ending: null,
    initTime: '09:00',
    endTime: null,
    ticketId: 't-1',
    authorId: 'u-1',
    createdAt: NOW.toISOString(),
    author: { id: 'u-1', name: 'Técnico', email: 'agent@example.com' },
    pausedAt: null,
    pausedMs: 0,
    lockedReason: null,
    ...over,
  });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
    installApiStubs();
    loginAs('AGENT', 'u-1');
  });
  afterEach(() => vi.useRealTimers());

  it('AC-17: pausar grava no servidor', async () => {
    preStore = [row()];
    renderComponent('t-1', false);
    fireEvent.click(await screen.findByTestId('worklog-timer-pause-btn'));
    await waitFor(() =>
      expect(
        vi
          .mocked(api.post)
          .mock.calls.some(([url]) =>
            String(url).endsWith('/pre-appointments/pre-1/pause'),
          ),
      ).toBe(true),
    );
    expect(
      await screen.findByTestId('worklog-timer-resume-btn'),
    ).toBeInTheDocument();
  });

  it('AC-17: retomar grava no servidor', async () => {
    preStore = [
      row({ pausedAt: new Date(NOW.getTime() - 10 * 60_000).toISOString() }),
    ];
    renderComponent('t-1', false);
    fireEvent.click(await screen.findByTestId('worklog-timer-resume-btn'));
    await waitFor(() =>
      expect(
        vi
          .mocked(api.post)
          .mock.calls.some(([url]) =>
            String(url).endsWith('/pre-appointments/pre-1/resume'),
          ),
      ).toBe(true),
    );
  });

  it('AC-17: o relógio desconta a pausa que o servidor já somou', async () => {
    preStore = [row({ pausedMs: 10 * 60_000 })];
    renderComponent('t-1', false);
    await waitFor(() =>
      expect(screen.getByTestId('worklog-timer-display')).toHaveTextContent(
        '00:50:00',
      ),
    );
  });

  it('AC-17: pausado, o relógio fica parado no instante da pausa gravado no servidor', async () => {
    preStore = [
      row({ pausedAt: new Date(NOW.getTime() - 20 * 60_000).toISOString() }),
    ];
    renderComponent('t-1', false);
    await waitFor(() =>
      expect(screen.getByTestId('worklog-timer-display')).toHaveTextContent(
        '00:40:00',
      ),
    );
    expect(screen.getByTestId('worklog-timer-resume-btn')).toBeInTheDocument();
  });

  it('AC-20: cronômetro encerrado pelo sistema mostra o motivo e não oferece remover', async () => {
    preStore = [
      row({
        ending: NOW.toISOString(),
        endTime: '10:00',
        lockedReason: 'LIMIT',
      }),
    ];
    renderComponent('t-1', false);
    expect(
      await screen.findByText(/encerrado automaticamente/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('worklog-pre-delete-btn'),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId('worklog-pre-convert-btn')).toBeInTheDocument();
  });

  it('AC-20: o encerrado por pausa também mostra o motivo; o comum continua removível', async () => {
    preStore = [
      row({
        id: 'pre-2',
        ending: NOW.toISOString(),
        endTime: '10:00',
        lockedReason: 'PAUSE_EXPIRED',
      }),
      row({ id: 'pre-3', ending: NOW.toISOString(), endTime: '10:00' }),
    ];
    renderComponent('t-1', false);
    expect(await screen.findByText(/pausa de 2 dias/i)).toBeInTheDocument();
    expect(screen.getAllByTestId('worklog-pre-delete-btn')).toHaveLength(1);
  });
});

describe('TicketWorklogs: liberações (DMTE-462 T5)', () => {
  const pending = {
    ...mockWorklogs[0],
    id: 'wl-pend',
    approvalType: 'LANCAMENTO',
    approvalStatus: 'PENDING',
    approvalReason:
      'O início 12/11 08:10 não cai na janela de nenhuma agenda deste ticket. A regra: dentro da janela.',
  };
  beforeEach(() => {
    vi.useRealTimers();
    installApiStubs();
    loginAs('AGENT', 'u-1');
  });

  it('AC-24: o apontamento pendente aparece marcado como Pendente de liberação, com o motivo', async () => {
    currentWorklogs = [
      pending,
      {
        ...mockWorklogs[1],
        approvalStatus: 'APPROVED',
        approvalType: 'LANCAMENTO',
      },
    ];
    renderComponent('t-1', false);
    const item = await screen.findByTestId('worklog-item-wl-pend');
    const mark = within(item).getByTestId('worklog-pending-mark');
    expect(mark).toHaveTextContent('Pendente de liberação');
    expect(mark).toHaveAttribute(
      'title',
      expect.stringContaining('não cai na janela'),
    );
    expect(
      within(screen.getByTestId('worklog-item-wl-2')).queryByTestId(
        'worklog-pending-mark',
      ),
    ).not.toBeInTheDocument();
  });

  it('AC-24: o pendente conta nos totais como qualquer apontamento faturável', async () => {
    currentWorklogs = [pending];
    renderComponent('t-1', false);
    await screen.findByTestId('worklog-item-wl-pend');
    expect(screen.getAllByText(/Faturável/).length).toBeGreaterThan(0);
  });

  it('AC-22: ao salvar um lançamento que virou pendente, mostra o motivo explicado', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        id: 'wl-new',
        approvalStatus: 'PENDING',
        approvalType: 'LANCAMENTO',
        approvalReason:
          'O início 12/11 08:10 não cai na janela de nenhuma agenda deste ticket.',
      },
    });
    renderComponent('t-1', true);
    fireEvent.change(await screen.findByTestId('worklog-description-input'), {
      target: { value: 'Atendimento fora da agenda' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    const notice = await screen.findByTestId('worklog-approval-notice');
    expect(notice).toHaveTextContent(/enviado para liberação/i);
    expect(notice).toHaveTextContent('não cai na janela');
  });

  it('AC-22: ao salvar um lançamento comum, não mostra aviso de liberação', async () => {
    renderComponent('t-1', true);
    fireEvent.change(await screen.findByTestId('worklog-description-input'), {
      target: { value: 'Atendimento normal' },
    });
    fireEvent.submit(screen.getByTestId('worklog-form'));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(
      screen.queryByTestId('worklog-approval-notice'),
    ).not.toBeInTheDocument();
  });
});
