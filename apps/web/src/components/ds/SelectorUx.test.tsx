import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { EzMultiSelect } from './EzMultiSelect';
import { EzSearch } from './EzSearch';
import { EzSearchSelect } from './EzSearchSelect';
import { EzSelect } from './EzSelect';

const options = [
  {
    value: 'sp',
    label: 'São Paulo — Unidade de atendimento da região central',
  },
  { value: 'rj', label: 'Rio de Janeiro' },
];

function ClientSearch() {
  const [client, setClient] = useState<string | number | null>('sp');
  return (
    <EzSearch
      label="Cliente"
      value={client}
      onChange={setClient}
      options={options}
    />
  );
}

it('reabre todas as alternativas, restaura a escolha ao cancelar e permite trocar pelo teclado', async () => {
  const user = userEvent.setup();
  render(<ClientSearch />);
  const input = screen.getByRole('combobox');
  await user.click(input);
  expect(screen.getAllByRole('option')).toHaveLength(2);
  await user.keyboard('rio{Escape}');
  expect(input).toHaveValue(options[0].label);
  await user.click(input);
  await user.keyboard('rio{Enter}');
  expect(input).toHaveValue(options[1].label);
});

it('limpar devolve o foco à busca e permite selecionar sem outro toque', async () => {
  const user = userEvent.setup();
  render(<ClientSearch />);
  const input = screen.getByRole('combobox');
  const clear = screen.getByTitle('Limpar seleção');
  await user.click(clear);
  expect(input).toHaveFocus();
  expect(input).toHaveValue('');
  expect(clear).toHaveClass('ez-touch-target');
  await user.keyboard('rio{Enter}');
  expect(input).toHaveValue(options[1].label);
});

it.each([
  ['busca', <EzSearch options={options} />],
  [
    'busca com lista',
    <EzSearchSelect options={options} value="" onChange={vi.fn()} />,
  ],
  ['seleção múltipla', <EzMultiSelect options={options} />],
  [
    'seleção simples',
    <EzSelect>
      {options.map(({ value, label }) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </EzSelect>,
  ],
] as const)(
  '%s mantém opções legíveis e alvos de toque na largura do campo',
  async (_, field) => {
    const user = userEvent.setup();
    render(field);
    await user.click(screen.getByRole('combobox'));
    expect(screen.getByRole('listbox')).toHaveClass('w-full');
    for (const item of screen.getAllByRole('option')) {
      expect(item).toHaveClass('ez-touch-target');
      expect(item.querySelector('span')).not.toHaveClass('truncate');
    }
  },
);

it('a busca múltipla aceita variação de acento sem alterar o rótulo', async () => {
  const user = userEvent.setup();
  render(<EzMultiSelect options={options} />);
  await user.type(screen.getByRole('combobox'), 'sao');
  expect(screen.getByRole('option')).toHaveTextContent(options[0].label);
});

it('a lista simples localiza o prefixo sem acento e mantém o item destacado', async () => {
  const user = userEvent.setup();
  render(
    <EzSelect defaultValue="rj">
      <option value="rj">Rio</option>
      <option value="sp">Águas Claras</option>
    </EzSelect>,
  );
  const field = screen.getByRole('combobox');
  await user.click(field);
  await user.keyboard('agua');
  expect(field).toHaveAttribute(
    'aria-activedescendant',
    screen.getByRole('option', { name: 'Águas Claras' }).id,
  );
});

it('a seleção múltipla permite remover um item ou limpar todos com alvos de toque distintos', () => {
  render(<EzMultiSelect options={options} value={['sp', 'rj']} />);
  for (const button of screen.getAllByRole('button', {
    name: /Remover|Limpar/,
  })) {
    expect(button).toHaveClass('ez-touch-target');
  }
});

it('reposiciona a lista quando a área visível diminui e restaura a posição ao ganhar espaço', async () => {
  const user = userEvent.setup();
  render(<EzSearch options={options} />);
  await user.click(screen.getByRole('combobox'));
  const list = screen.getByRole('listbox');
  const parent = list.parentElement!;
  const rect = vi.spyOn(parent, 'getBoundingClientRect');
  rect.mockReturnValue(new DOMRect(20, 560, 280, 70));
  Object.defineProperty(list, 'scrollHeight', { value: 200 });
  window.dispatchEvent(new Event('resize'));
  expect(list.style.bottom).toBe('100%');
  expect(list.style.top).toBe('');
  rect.mockReturnValue(new DOMRect(20, 10, 280, 70));
  window.dispatchEvent(new Event('resize'));
  expect(list.style.bottom).toBe('');
  expect(list.style.top).toBe('100%');
  rect.mockRestore();
});

it('mantém a mesma altura de linha nos rótulos de Cliente e Mesa', () => {
  render(
    <>
      <ClientSearch />
      <EzSearchSelect
        label="Mesa"
        options={options}
        value=""
        onChange={vi.fn()}
      />
    </>,
  );
  for (const label of ['Cliente', 'Mesa']) {
    expect(screen.getByText(label)).toHaveClass('leading-none', 'mb-0.5');
  }
});

it.each(['Enter', 'Escape', 'clique'])(
  'começa outra busca sem sair do campo após %s',
  async (action) => {
    const user = userEvent.setup();
    render(<ClientSearch />);
    const input = screen.getByRole('combobox');
    await user.click(input);
    await user.keyboard('rio');
    if (action === 'clique') await user.click(screen.getByRole('option'));
    else await user.keyboard('{' + action + '}');
    expect(input).toHaveFocus();
    expect(input).toHaveValue(options[action === 'Escape' ? 0 : 1].label);
    await user.keyboard('sao');
    expect(input).toHaveValue('sao');
    expect(screen.getByRole('option')).toHaveTextContent(options[0].label);
  },
);

it('abre o seletor compacto com espaço para o texto e o indicador junto à borda direita', async () => {
  const user = userEvent.setup();
  render(
    <EzSelect variant="compact" aria-label="Agrupar por">
      <option>Nenhum</option>
      <option>Mesa de serviço</option>
    </EzSelect>,
  );
  const field = screen.getByRole('combobox');
  const anchor = field.closest('.relative')!.parentElement!;
  const rect = vi
    .spyOn(anchor, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(window.innerWidth - 100, 40, 92, 32));
  await user.click(field);
  const menu = screen.getByRole('listbox');
  expect(menu.parentElement).toBe(anchor);
  expect(parseFloat(menu.style.width)).toBeGreaterThanOrEqual(180);
  expect(
    parseFloat(menu.style.left) + parseFloat(menu.style.width),
  ).toBeLessThanOrEqual(100);
  rect.mockReturnValue(new DOMRect(12, 40, 320, 32));
  window.dispatchEvent(new Event('resize'));
  expect(menu).toHaveStyle({ width: '320px', left: '0px' });
  await user.keyboard('{Escape}');
  expect(field).toHaveFocus();
});
