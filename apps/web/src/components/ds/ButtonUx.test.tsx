import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Trash2 } from 'lucide-react';
import { expect, it, vi } from 'vitest';
import { EzActionsButton } from './EzActionsButton';
import { EzButton } from './EzButton';
import { EzSplitButton } from './EzSplitButton';

const actions = [
  { label: 'Copiar', onClick: vi.fn() },
  { label: 'Indisponível', disabled: true, onClick: vi.fn() },
  { label: 'Remover', danger: true, onClick: vi.fn() },
];

it('separa a ação primária do menu e preserva o envio do formulário', async () => {
  const user = userEvent.setup();
  const submit = vi.fn();
  const ref = createRef<HTMLButtonElement>();
  render(
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <EzSplitButton label="Salvar" ref={ref} type="submit" actions={actions} />
    </form>,
  );
  await user.tab();
  expect(ref.current).toHaveFocus();
  await user.keyboard('{ArrowDown}');
  expect(screen.queryByRole('menu')).toBeNull();
  await user.tab();
  const trigger = screen.getByRole('button', { name: 'Mais ações' });
  expect(trigger).toHaveFocus();
  await user.keyboard('{ArrowUp}');
  const menu = screen.getByRole('menu', { name: 'Mais ações' });
  expect(trigger).toHaveAttribute('aria-controls', menu.id);
  expect(screen.getByText('Remover')).toHaveFocus();
  expect(screen.getByText('Remover')).toHaveClass('text-red-700');
  await user.keyboard('{Home}{ArrowDown}');
  expect(screen.getByText('Remover')).toHaveFocus();
  expect(screen.getByText('Indisponível')).toBeDisabled();
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  await user.keyboard('{ArrowDown}{Enter}');
  expect(actions[0].onClick).toHaveBeenCalledTimes(1);
  expect(trigger).toHaveFocus();
  expect(submit).not.toHaveBeenCalled();
  await user.click(ref.current!);
  expect(submit).toHaveBeenCalledTimes(1);
});

it('sai do menu por Tab e retorna ao gatilho com Shift+Tab', async () => {
  const user = userEvent.setup();
  render(
    <>
      <EzSplitButton label="Salvar" actions={actions} />
      <button>Depois</button>
    </>,
  );
  const trigger = screen.getByLabelText('Mais ações');
  await user.click(trigger);
  await user.tab({ shift: true });
  expect(trigger).toHaveFocus();
  expect(screen.queryByRole('menu')).toBeNull();
  await user.click(trigger);
  await user.tab();
  expect(screen.getByText('Depois')).toHaveFocus();
});

it.each(['loading', 'disabled'] as const)(
  'fecha o menu e bloqueia a ação durante %s',
  async (state) => {
    const user = userEvent.setup();
    const props = { label: 'Salvar', actions, onClick: vi.fn() };
    const { rerender } = render(<EzSplitButton {...props} />);
    await user.click(screen.getByLabelText('Mais ações'));
    expect(screen.getByRole('menu')).toBeVisible();
    rerender(<EzSplitButton {...props} {...{ [state]: true }} />);
    expect(screen.queryByRole('menu')).toBeNull();
    const primary = screen.getByRole('button', { name: 'Salvar' });
    expect(primary).toBeDisabled();
    expect(screen.getByLabelText('Mais ações')).toBeDisabled();
    if (state === 'loading')
      expect(primary).toHaveAttribute('aria-busy', 'true');
    await user.click(primary);
    expect(props.onClick).not.toHaveBeenCalled();
    rerender(<EzSplitButton {...props} />);
    expect(screen.queryByRole('menu')).toBeNull();
  },
);

it('mantém apenas o indicador no botão de ícone durante o carregamento', () => {
  render(<EzButton rightIcon={Trash2} aria-label="Remover tarefa" loading />);
  const button = screen.getByRole('button', { name: 'Remover tarefa' });
  expect(button.querySelectorAll('svg')).toHaveLength(1);
  expect(button.querySelector('svg')).toHaveClass('animate-spin');
});

it.each([EzActionsButton, EzSplitButton])(
  '$displayName mantém alvos de toque e limita a lista ao espaço acima',
  async (Field) => {
    const user = userEvent.setup();
    render(<Field label="Salvar" actions={actions} />);
    const trigger = screen.getAllByRole('button').at(-1)!;
    for (const button of screen.getAllByRole('button'))
      expect(button).toHaveClass('ez-touch-target');
    vi.spyOn(trigger.parentElement!, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, window.innerHeight - 48, 150, 44),
    );
    await user.click(trigger);
    const menu = screen.getByRole('menu');
    expect(menu.style.bottom).toBe('100%');
    for (const item of screen.getAllByRole('menuitem'))
      expect(item).toHaveClass('ez-touch-target');
  },
);

it('mantém contraste do gatilho sobre o fundo cinza ao passar o mouse', () => {
  render(<EzActionsButton label="Modelos" actions={actions} />);
  expect(screen.getByRole('button', { name: 'Modelos' })).toHaveClass(
    'text-brand-700',
    'hover:bg-gray-80',
  );
});
