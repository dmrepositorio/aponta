import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { OrganizationBillingTab } from './OrganizationBillingTab';
import { OrganizationCreateBillingCard } from './OrganizationCreateBillingCard';

const RANGE = 'Dia de vencimento deve ser entre 1 e 31';

// #920: o limite era recusado sem dizer o intervalo aceito.
describe('dia de vencimento fora de 1 a 31', () => {
  it('o cadastro mostra a mensagem do esquema no campo', () => {
    render(
      <OrganizationCreateBillingCard
        register={vi.fn() as never}
        dueDayError={RANGE}
      />,
    );
    expect(screen.getByText(RANGE)).toBeInTheDocument();
  });

  it.each([
    [32, true],
    [0, true],
    [31, false],
  ])('na aba Faturamento, o dia %s bloqueia salvar: %s', (dueDay, blocked) => {
    render(
      <OrganizationBillingTab
        orgDetail={{ id: 'org-1' } as never}
        billingDraft={{ billingDueDay: dueDay }}
        setBillingDraft={vi.fn()}
        updateOrgMutation={{ isPending: false, mutate: vi.fn() } as never}
      />,
    );
    const save = screen.getByRole('button', { name: /Salvar Preferências/ });
    expect(save.hasAttribute('disabled')).toBe(blocked);
    expect(screen.queryByText(RANGE) !== null).toBe(blocked);
  });
});
