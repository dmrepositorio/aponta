import { useState } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EzSearchSelect, EzSearchSelectOption } from './EzSearchSelect';

const agents: EzSearchSelectOption[] = [
  { value: 'u1', label: 'Ana Souza' },
  { value: 'u2', label: 'Bruno Lima' },
  { value: 'u3', label: 'João Pé', disabled: true },
  { value: 'u4', label: 'Márcia Souto' },
];

/** Controlado como nas telas: o pai guarda o valor e repassa. */
function Controlled({
  initial = 'u2',
  onChange,
}: {
  initial?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <EzSearchSelect
        label="Atribuído a"
        options={agents}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      <button type="button">fora</button>
    </>
  );
}

function setup(initial?: string) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Controlled initial={initial} onChange={onChange} />);
  const combobox = screen.getByRole('combobox');
  const optionNames = () =>
    screen.queryAllByRole('option').map((option) => option.textContent);
  return { user, onChange, combobox, optionNames };
}

// Seletor de escolha única com busca por trecho, para listas longas como a de agentes (issue 713, #498).
describe('EzSearchSelect (#713)', () => {
  it('o campo é um combobox com o nome do rótulo e mostra a opção escolhida', () => {
    const { combobox } = setup();
    expect(combobox).toHaveAccessibleName('Atribuído a');
    expect(combobox).toHaveAttribute('aria-autocomplete', 'list');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
    expect(combobox).toHaveValue('Bruno Lima');
  });

  it('digitar filtra por trecho, sem diferenciar maiúsculas nem acentos', async () => {
    const { user, combobox, optionNames } = setup();
    await user.clear(combobox);
    await user.type(combobox, 'SOU');
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    expect(optionNames()).toEqual(['Ana Souza', 'Márcia Souto']);

    await user.clear(combobox);
    await user.type(combobox, 'marcia');
    expect(optionNames()).toEqual(['Márcia Souto']);
  });

  it('clicar numa opção chama onChange, fecha a lista e mostra o rótulo escolhido', async () => {
    const { user, onChange, combobox, optionNames } = setup();
    await user.clear(combobox);
    await user.type(combobox, 'ana');
    const ana = screen
      .queryAllByRole('option')
      .find((option) => option.textContent === 'Ana Souza');
    expect(ana).toBeDefined();
    await user.click(ana as HTMLElement);
    expect(onChange).toHaveBeenCalledWith('u1');
    expect(optionNames()).toEqual([]);
    expect(combobox).toHaveValue('Ana Souza');
  });

  it('teclado: seta abre e move, aria-activedescendant segue, Enter escolhe', async () => {
    const { user, onChange, combobox } = setup();
    act(() => combobox.focus());
    await user.keyboard('{ArrowDown}');
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    const activeText = () =>
      document.getElementById(
        combobox.getAttribute('aria-activedescendant') ?? '',
      )?.textContent;
    // Abre na opção escolhida (Bruno Lima); a seguinte habilitada pula João Pé.
    expect(activeText()).toBe('Bruno Lima');
    await user.keyboard('{ArrowDown}');
    expect(activeText()).toBe('Márcia Souto');
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('u4');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
  });

  it('Esc fecha e volta ao rótulo escolhido, sem chamar onChange', async () => {
    const { user, onChange, combobox, optionNames } = setup();
    await user.clear(combobox);
    await user.type(combobox, 'ana');
    await user.keyboard('{Escape}');
    expect(optionNames()).toEqual([]);
    expect(combobox).toHaveValue('Bruno Lima');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('clique fora fecha e volta ao rótulo escolhido', async () => {
    const { user, onChange, combobox, optionNames } = setup();
    await user.clear(combobox);
    await user.type(combobox, 'ana');
    await user.click(screen.getByText('fora'));
    expect(optionNames()).toEqual([]);
    expect(combobox).toHaveValue('Bruno Lima');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opção desabilitada aparece marcada e não pode ser escolhida', async () => {
    const { user, onChange, combobox } = setup();
    await user.clear(combobox);
    await user.type(combobox, 'joao');
    const joao = screen
      .queryAllByRole('option')
      .find((option) => option.textContent === 'João Pé');
    expect(joao).toHaveAttribute('aria-disabled', 'true');
    await user.click(joao as HTMLElement);
    await user.keyboard('{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('sem resultado: mostra o aviso e Enter não escolhe nada', async () => {
    const { user, onChange, combobox, optionNames } = setup();
    await user.clear(combobox);
    await user.type(combobox, 'zzz');
    expect(optionNames()).toEqual([]);
    expect(screen.queryByText('Nenhum resultado encontrado')).not.toBeNull();
    await user.keyboard('{Enter}');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('sem valor escolhido o campo fica vazio e mostra o placeholder', () => {
    render(
      <EzSearchSelect
        aria-label="Atribuído a"
        options={agents}
        value=""
        placeholder="Não atribuído"
        onChange={() => undefined}
      />,
    );
    const combobox = screen.getByRole('combobox');
    expect(combobox).toHaveAccessibleName('Atribuído a');
    expect(combobox).toHaveValue('');
    expect(combobox).toHaveAttribute('placeholder', 'Não atribuído');
  });

  it('desabilitado não abre a lista', async () => {
    const user = userEvent.setup();
    render(
      <EzSearchSelect
        aria-label="Atribuído a"
        options={agents}
        value="u1"
        disabled
        onChange={() => undefined}
      />,
    );
    const combobox = screen.getByRole('combobox');
    expect(combobox).toBeDisabled();
    await user.click(combobox);
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });
});

// Achados do QA no PR 714: o texto digitado entrava depois do rótulo escolhido
// ("Bruno Limaana") e havia comportamentos sem teste que os pegasse.
describe('EzSearchSelect: busca sem limpar o campo e lacunas do QA (#713)', () => {
  it('clicar e digitar busca só o que foi digitado, mostrando a escolha como dica', async () => {
    const { user, combobox, optionNames } = setup();
    await user.click(combobox);
    expect(combobox).toHaveValue('');
    expect(combobox).toHaveAttribute('placeholder', 'Bruno Lima');
    await user.keyboard('ana');
    expect(combobox).toHaveValue('ana');
    expect(optionNames()).toEqual(['Ana Souza']);
  });

  it('digitar com o foco vindo do teclado também abre e busca', async () => {
    const { user, combobox, optionNames } = setup();
    act(() => combobox.focus());
    await user.keyboard('lima');
    expect(combobox).toHaveAttribute('aria-expanded', 'true');
    expect(combobox).toHaveValue('lima');
    expect(optionNames()).toEqual(['Bruno Lima']);
  });

  it('clicar sem digitar abre a lista inteira, com a escolha marcada', async () => {
    const { user, combobox, optionNames } = setup();
    await user.click(combobox);
    expect(optionNames()).toEqual([
      'Ana Souza',
      'Bruno Lima',
      'João Pé',
      'Márcia Souto',
    ]);
    const bruno = screen
      .queryAllByRole('option')
      .find((option) => option.textContent === 'Bruno Lima');
    expect(bruno).toHaveAttribute('aria-selected', 'true');
    expect(combobox.getAttribute('aria-controls')).toBe(
      screen.queryByRole('listbox')?.id,
    );
  });

  it('seta para cima sobe e pula a desabilitada', async () => {
    const { user, combobox } = setup('u4');
    act(() => combobox.focus());
    await user.keyboard('{ArrowDown}');
    const activeText = () =>
      document.getElementById(
        combobox.getAttribute('aria-activedescendant') ?? '',
      )?.textContent;
    expect(activeText()).toBe('Márcia Souto');
    await user.keyboard('{ArrowUp}');
    expect(activeText()).toBe('Bruno Lima');
  });

  it('Tab fecha a lista e volta à escolha anterior', async () => {
    const { user, onChange, combobox, optionNames } = setup();
    await user.click(combobox);
    await user.keyboard('ana');
    await user.tab();
    expect(optionNames()).toEqual([]);
    expect(combobox).toHaveValue('Bruno Lima');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('focar e sair sem abrir a lista volta a mostrar a escolha', async () => {
    const { user, combobox } = setup();
    act(() => combobox.focus());
    expect(combobox).toHaveValue('');
    await user.click(screen.getByText('fora'));
    expect(combobox).toHaveValue('Bruno Lima');
  });

  it('Enter com a lista fechada não escolhe nada, nem a opção que estava ativa', async () => {
    const { user, onChange, combobox } = setup();
    act(() => combobox.focus());
    // Abre, move para Márcia e fecha com Esc: a opção ativa continua guardada.
    await user.keyboard('{ArrowDown}{ArrowDown}{Escape}{Enter}');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('com a primeira opção desabilitada, abrir sem escolha ativa a primeira habilitada', async () => {
    const user = userEvent.setup();
    render(
      <EzSearchSelect
        aria-label="Atribuído a"
        options={[
          { value: 'x', label: 'Inativo', disabled: true },
          { value: 'y', label: 'Ativo' },
        ]}
        value=""
        onChange={() => undefined}
      />,
    );
    const combobox = screen.getByRole('combobox');
    act(() => combobox.focus());
    await user.keyboard('{ArrowDown}');
    expect(
      document.getElementById(
        combobox.getAttribute('aria-activedescendant') ?? '',
      )?.textContent,
    ).toBe('Ativo');
  });

  it('o rótulo visível vence o aria-label no nome acessível', () => {
    render(
      <EzSearchSelect
        label="Responsável"
        aria-label="Outro nome"
        options={agents}
        value="u1"
        onChange={() => undefined}
      />,
    );
    expect(screen.getByRole('combobox')).toHaveAccessibleName('Responsável');
  });

  it('clicar numa opção mantém o foco no campo', async () => {
    const { user, combobox } = setup();
    await user.click(combobox);
    const ana = screen
      .queryAllByRole('option')
      .find((option) => option.textContent === 'Ana Souza');
    await user.click(ana as HTMLElement);
    expect(document.activeElement).toBe(combobox);
  });
});
