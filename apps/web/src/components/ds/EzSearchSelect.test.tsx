import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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

  // Terceira devolução do QA no PR 714: com o foco no campo, a escolha aparece como dica e na
  // descrição, nunca no valor, senão o que se digita depois soma ao rótulo. As três asserções
  // de "mostra o rótulo" com o foco no campo mudaram para isso; fora do campo, o rótulo volta.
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
    expect(combobox).toHaveValue('');
    expect(combobox).toHaveAttribute('placeholder', 'Ana Souza');
    expect(combobox).toHaveAccessibleDescription('Escolhido: Ana Souza');
    await user.tab();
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
    expect(combobox).toHaveValue('');
    expect(combobox).toHaveAttribute('placeholder', 'Bruno Lima');
    expect(onChange).not.toHaveBeenCalled();
    await user.tab();
    expect(combobox).toHaveValue('Bruno Lima');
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

// Segunda devolução do QA no PR 714: com o foco já no campo, reabrir e digitar
// ainda somava ao rótulo ("Ana Souzabru"), e faltavam formulário e leitor de tela.
describe('EzSearchSelect: segunda rodada do QA (#713)', () => {
  it('escolher, clicar de novo no campo e digitar busca só o texto digitado', async () => {
    const { user, combobox, optionNames } = setup();
    await user.click(combobox);
    const ana = screen
      .queryAllByRole('option')
      .find((option) => option.textContent === 'Ana Souza');
    await user.click(ana as HTMLElement);
    expect(combobox).toHaveAttribute('placeholder', 'Ana Souza');
    await user.click(combobox);
    await user.keyboard('bru');
    expect(combobox).toHaveValue('bru');
    expect(optionNames()).toEqual(['Bruno Lima']);
  });

  it('fechar com Esc e reabrir pelo teclado também começa a busca do zero', async () => {
    const { user, combobox, optionNames } = setup();
    await user.click(combobox);
    await user.keyboard('{Escape}{ArrowDown}');
    expect(combobox).toHaveValue('');
    await user.keyboard('ana');
    expect(optionNames()).toEqual(['Ana Souza']);
  });

  it('Enter com a lista aberta escolhe sem enviar o formulário em volta', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const onChange = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <EzSearchSelect
          aria-label="Atribuído a"
          options={agents}
          value="u2"
          onChange={onChange}
        />
      </form>,
    );
    await user.click(screen.getByRole('combobox'));
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('u2');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('o leitor de tela ouve a escolha atual pela descrição do campo', async () => {
    const { user, combobox } = setup();
    expect(combobox).toHaveAccessibleDescription('Escolhido: Bruno Lima');
    await user.click(combobox);
    expect(combobox).toHaveValue('');
    expect(combobox).toHaveAccessibleDescription('Escolhido: Bruno Lima');
  });

  it('sem escolha não há descrição de escolha', () => {
    render(
      <EzSearchSelect
        aria-label="Atribuído a"
        options={agents}
        value=""
        onChange={() => undefined}
      />,
    );
    expect(screen.getByRole('combobox')).not.toHaveAccessibleDescription(
      /Escolhido/,
    );
  });

  it('apertar o mouse na lista, fora de uma opção, não tira o foco do campo', async () => {
    const { user, combobox } = setup();
    await user.click(combobox);
    const listbox = screen.getByRole('listbox');
    // fireEvent devolve false quando o handler chamou preventDefault: o foco fica no
    // campo e o onBlur não fecha a lista ao arrastar a barra de rolagem.
    expect(fireEvent.mouseDown(listbox)).toBe(false);
  });
});

// Terceira devolução do QA no PR 714: depois de fechar a lista com o foco no campo, digitar
// direto (sem reabrir) somava ao rótulo. A regra testada aqui vale para toda combinação:
// com o foco no campo, o valor é só o que a pessoa digitou.
type UserEventApi = ReturnType<typeof userEvent.setup>;
const optionByName = (name: string) =>
  screen.queryAllByRole('option').find((option) => option.textContent === name);

const closeWithFocusKept: [
  string,
  (user: UserEventApi, combobox: HTMLElement) => Promise<void>,
][] = [
  [
    'Esc',
    async (user, combobox) => {
      await user.click(combobox);
      await user.keyboard('{Escape}');
    },
  ],
  [
    'Enter na escolha atual',
    async (user, combobox) => {
      await user.click(combobox);
      await user.keyboard('{Enter}');
    },
  ],
  [
    'seta para cima e Enter',
    async (user, combobox) => {
      await user.click(combobox);
      await user.keyboard('{ArrowUp}{Enter}');
    },
  ],
  [
    'clique numa opção',
    async (user, combobox) => {
      await user.click(combobox);
      await user.click(optionByName('Márcia Souto') as HTMLElement);
    },
  ],
  [
    'só teclado: foco, seta e Enter',
    async (user, combobox) => {
      act(() => combobox.focus());
      await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    },
  ],
];

const continueTyping: [
  string,
  (user: UserEventApi) => Promise<void>,
  string,
  string[],
][] = [
  [
    'digitar direto',
    async (user) => user.keyboard('ana'),
    'ana',
    ['Ana Souza'],
  ],
  [
    'apagar e digitar',
    async (user) => user.keyboard('{Backspace}li'),
    'li',
    ['Bruno Lima'],
  ],
  [
    'colar',
    async (user) => user.paste('souza'),
    'souza',
    ['Ana Souza', 'Márcia Souto'],
  ],
];

describe('EzSearchSelect: terceira rodada do QA, o texto nunca soma ao rótulo (#713)', () => {
  describe.each(closeWithFocusKept)(
    'fechou com %s',
    (_closeLabel, closeList) => {
      it.each(continueTyping)(
        'e depois %s: o campo tem só o texto novo e a busca acha',
        async (_typingLabel, typeMore, expectedValue, expectedOptions) => {
          const { user, combobox, optionNames } = setup('u1');
          await closeList(user, combobox);
          expect(combobox).toHaveAttribute('aria-expanded', 'false');
          expect(document.activeElement).toBe(combobox);
          expect(combobox).toHaveValue('');
          await typeMore(user);
          expect(combobox).toHaveValue(expectedValue);
          expect(optionNames()).toEqual(expectedOptions);
        },
      );
    },
  );

  it('escolher Bruno Lima e digitar sem clicar (linha 4 do parecer)', async () => {
    const { user, combobox, optionNames } = setup();
    await user.click(combobox);
    await user.click(optionByName('Bruno Lima') as HTMLElement);
    await user.keyboard('ana');
    expect(combobox).toHaveValue('ana');
    expect(optionNames()).toEqual(['Ana Souza']);
  });
});
