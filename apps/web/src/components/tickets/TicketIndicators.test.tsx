import { act, cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { Ticket } from '../../hooks/useTickets';
import { TicketKanbanCard } from './TicketKanbanCard';
import { TicketKanbanNavigation } from './TicketKanbanNavigation';
import { TicketSlaCell } from './TicketListCells';
import { COLUMNS } from './ticketListColumns';

afterEach(cleanup);
const deadline = '2026-12-31T19:30:00.000Z';
const internal = {
  asOf: '2026-12-31T18:30:00.000Z',
  effectiveResponseDeadline: deadline,
  slaPercent: 80,
  remainingMinutes: 60,
};
function sample(extra: Record<string, unknown> = {}, external = false): Ticket {
  return {
    id: '1',
    title: 'Chamado',
    protocol: 'TEST-1',
    priority: 'HIGH',
    status: 'OPEN',
    createdAt: '2026-12-31T14:00:00Z',
    resolveDeadline: '2026-12-31T19:00:00Z',
    resolveSlaStatus: 'AT_RISK',
    responseSlaStatus: 'ON_TRACK',
    slaAccumulatedPauseTime: 30,
    indicators: {
      effectiveResolveDeadline: deadline,
      internal: external ? undefined : { ...internal, ...extra },
    },
  } as Ticket;
}
it('mostra o mesmo prazo efetivo na lista, quadro e datas opcionais sem duplicar pausa', () => {
  const ticket = sample();
  render(
    <MemoryRouter>
      <TicketKanbanCard ticket={ticket} />
      <TicketSlaCell ticket={ticket} />
      {COLUMNS.filter((c) =>
        ['responseDeadline', 'resolveDeadline'].includes(c.id),
      ).map((c) => (
        <div key={c.id} data-testid={c.id}>
          {c.render(ticket)}
        </div>
      ))}
    </MemoryRouter>,
  );
  expect(
    screen.getAllByRole('progressbar', { name: 'SLA consumido' }),
  ).toHaveLength(2);
  expect(screen.getAllByText('Falta 1h')).toHaveLength(2);
  expect(screen.queryByText(/Solução/)).toBeNull();
  for (const id of ['responseDeadline', 'resolveDeadline'])
    expect(
      within(screen.getByTestId(id)).getByText('31/12/2026 16:30'),
    ).toBeVisible();
});
it('resumo externo contém só o prazo vigente', () => {
  render(<TicketSlaCell ticket={sample({}, true)} />);
  expect(screen.getByText(/Prazo ·/)).toHaveTextContent(
    'Prazo · 31/12/2026 16:30',
  );
  expect(screen.queryByText(/Resposta|SLA|Solução/)).toBeNull();
});
it('diferencia atraso e pausa, sem barra para intervalo inválido', () => {
  const { rerender } = render(
    <TicketSlaCell
      ticket={sample({ remainingMinutes: -15, slaPercent: 100 })}
    />,
  );
  expect(screen.getByText('15 min de atraso')).toBeVisible();
  rerender(
    <TicketSlaCell
      ticket={{ ...sample({ slaPercent: null }), slaPausedAt: deadline }}
    />,
  );
  expect(screen.getByText('Pausado')).toBeVisible();
  expect(screen.queryByRole('progressbar')).toBeNull();
});
it.each(['2026-12-31T18:00:00Z', '2026-12-31T20:00:00Z'])(
  'expõe a última data comprovada mesmo se o prazo for antecipado (%s)',
  (previousDeadline) => {
    const ticket = sample({
      deadlineChange: { origin: 'MANAGER', previousDeadline },
    });
    render(<TicketSlaCell ticket={ticket} />);
    expect(screen.getByText('Redefinido')).toBeVisible();
    const timeline = screen.getByRole('list', {
      name: 'Linha do tempo do prazo',
    });
    const times = within(timeline)
      .getAllByRole('listitem')
      .map((el) => el.querySelector('time')?.dateTime);
    expect(times).toEqual(
      [ticket.createdAt, internal.asOf, previousDeadline, deadline].sort(
        (a, b) => Date.parse(a) - Date.parse(b),
      ),
    );
  },
);
it('não atribui o início técnico ao gestor', () => {
  render(
    <TicketSlaCell
      ticket={sample({
        deadlineChange: { origin: 'TECHNICAL', previousDeadline: null },
      })}
    />,
  );
  expect(screen.getByText('Prazo técnico')).toBeVisible();
  expect(screen.queryByText('Redefinido')).toBeNull();
  expect(screen.queryByText(/Anterior/)).toBeNull();
});
it.each([
  [300, '3h · 37,5% restantes'],
  [480, 'Estimativa esgotada'],
  [600, '2h além da estimativa'],
] as const)(
  'detalha o saldo com %i minutos apontados',
  (consumedMinutes, label) => {
    render(
      <TicketSlaCell
        ticket={sample({
          effort: { minutes: 480, consumedMinutes, pendingMinutes: 60 },
        })}
      />,
    );
    expect(screen.getByText(label)).toBeVisible();
    expect(screen.getByText('Inclui 1h pendente')).toBeVisible();
    expect(
      screen.getByRole('progressbar', {
        name: 'Horas consumidas da estimativa',
      }),
    ).toHaveAttribute('aria-valuenow', consumedMinutes === 300 ? '63' : '100');
    if (consumedMinutes >= 480)
      expect(screen.getByText('Saldo 0h · 0%')).toBeVisible();
  },
);
it('distingue estimativa ausente, indisponível e não autorizada', () => {
  const { rerender } = render(
    <TicketSlaCell
      ticket={sample({
        effort: { minutes: null, consumedMinutes: 0, pendingMinutes: 0 },
      })}
    />,
  );
  expect(screen.getByText('Sem estimativa')).toBeVisible();
  rerender(<TicketSlaCell ticket={sample({ effort: null })} />);
  expect(screen.getByText('Estimativa indisponível')).toBeVisible();
  rerender(<TicketSlaCell ticket={sample()} />);
  expect(screen.queryByText(/estimativa/i)).toBeNull();
});
it.each([
  ['CURRENT', 'Em atendimento agendado'],
  ['UPCOMING', 'Agendado'],
  ['ENDED', 'Agenda encerrada'],
  ['NONE', 'Sem agenda'],
  [null, 'Agenda indisponível'],
] as const)(
  'mostra o estado da agenda %s sem expor compromissos',
  (schedule, label) => {
    const { rerender } = render(
      <TicketSlaCell ticket={sample({ schedule })} />,
    );
    expect(screen.getByText(label)).toBeVisible();
    rerender(<TicketSlaCell ticket={sample()} />);
    expect(screen.queryByText(/agenda/i)).toBeNull();
  },
);
it('apresenta a orientação gerencial sem transformar a sugestão em ação', () => {
  const { rerender } = render(
    <TicketSlaCell ticket={sample({ nextStep: 'Atribuir responsável' })} />,
  );
  expect(screen.getByText('Próximo passo')).toBeVisible();
  expect(screen.getByText('Atribuir responsável')).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
  rerender(<TicketSlaCell ticket={sample()} />);
  expect(screen.queryByText('Próximo passo')).toBeNull();
  rerender(
    <TicketSlaCell
      ticket={{
        ...sample({ nextStep: 'Atribuir responsável' }),
        status: 'CLOSED',
      }}
    />,
  );
  expect(screen.queryByText('Atribuir responsável')).toBeNull();
});
it('compacta a célula da grade sem diminuir o espaço dos cartões móveis', () => {
  const { rerender } = render(<TicketSlaCell ticket={sample()} />);
  const summary = () =>
    screen.getByRole('progressbar', { name: 'SLA consumido' }).parentElement;
  expect(summary()).toHaveClass('gap-0.5');
  rerender(<TicketSlaCell ticket={sample()} detailed />);
  expect(summary()).toHaveClass('gap-1.5');
});

it('no Kanban sem cliente, retira a linha vazia e dá prioridade ao atraso de resolução', () => {
  const ticket: Ticket = {
    ...sample({ slaPercent: 100, remainingMinutes: -60 }),
    resolveSlaStatus: 'BREACHED',
    responseSlaStatus: 'BREACHED',
  };
  render(
    <MemoryRouter>
      <TicketKanbanCard groupBy="status" ticket={ticket} />
      <TicketSlaCell ticket={ticket} />
    </MemoryRouter>,
  );
  const card = within(screen.getByRole('link'));
  expect(card.queryByText('—')).toBeNull();
  expect(card.getByText('1h de atraso')).toHaveClass('text-red-700');
  expect(card.getByText(/Resposta vencida ·/)).not.toHaveClass('text-red-700');
  expect(screen.getByText(/Resposta ·/)).toHaveClass('text-red-700');
  expect(card.getByText('Chamado').nextElementSibling).toContainElement(
    card.getByText(/Prazo ·/),
  );
});
it('identifica a resposta vencida quando a resolução ainda está no prazo', () => {
  render(
    <MemoryRouter>
      <TicketKanbanCard
        ticket={{ ...sample(), responseSlaStatus: 'BREACHED' }}
      />
    </MemoryRouter>,
  );
  expect(screen.getByText(/Resposta vencida ·/)).toHaveClass('text-red-700');
  expect(screen.getByText('Aberto')).toBeVisible();
});

it('até 720 px restaura o cartão do aplicativo e ao ampliar recupera o Kanban web', () => {
  const changes = new Set<(event: { matches: boolean }) => void>();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(max-width: 720px)',
    addEventListener: (
      _: string,
      change: (event: { matches: boolean }) => void,
    ) => {
      if (query === '(max-width: 720px)') changes.add(change);
    },
    removeEventListener: (
      _: string,
      change: (event: { matches: boolean }) => void,
    ) => changes.delete(change),
  }));
  try {
    const ticket: Ticket = {
      ...sample({ slaPercent: 100, remainingMinutes: -60 }),
      resolveSlaStatus: 'BREACHED',
      responseSlaStatus: 'BREACHED',
    };
    render(
      <MemoryRouter>
        <TicketKanbanNavigation
          toolbar={null}
          columns={[{ id: 'OPEN', label: 'Aberto', tickets: [ticket] }]}
        >
          {() => <TicketKanbanCard groupBy="status" ticket={ticket} />}
        </TicketKanbanNavigation>
      </MemoryRouter>,
    );
    const card = within(screen.getByRole('link'));
    const bar = () => card.getByRole('progressbar', { name: 'SLA consumido' });
    expect(card.getByText('—').parentElement).toHaveClass('mt-2');
    const response = card.getByText(/Resposta ·/);
    expect(response).toHaveClass('text-red-700');
    expect(
      bar().compareDocumentPosition(response) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(bar().firstElementChild).toHaveClass('h-1.5');
    expect(card.getByText('SLA · 100%')).toBeVisible();
    expect(bar().parentElement).toHaveClass('gap-1.5');
    act(() => changes.forEach((change) => change({ matches: false })));
    expect(card.queryByText('—')).toBeNull();
    expect(card.getByText(/Resposta vencida ·/)).not.toHaveClass(
      'text-red-700',
    );
    expect(bar().firstElementChild).toHaveClass('h-1');
  } finally {
    vi.unstubAllGlobals();
  }
});

it('distingue o consumo de resolução da resposta vencida no Kanban web sem mudar a lista', () => {
  const ticket: Ticket = { ...sample(), responseSlaStatus: 'BREACHED' };
  render(
    <MemoryRouter>
      <TicketKanbanCard ticket={ticket} />
      <TicketSlaCell ticket={ticket} />
    </MemoryRouter>,
  );
  const card = within(screen.getByRole('link'));
  expect(card.getByText(/Resposta vencida/)).toBeVisible();
  expect(
    card.getByText('SLA de resolução · 80%').parentElement,
  ).toHaveTextContent('Falta 1h');
  expect(
    card.getByRole('progressbar', { name: 'SLA consumido' }),
  ).toHaveAccessibleDescription(/resolução/);
  expect(screen.getByText('SLA · 80%')).toBeVisible();
});
