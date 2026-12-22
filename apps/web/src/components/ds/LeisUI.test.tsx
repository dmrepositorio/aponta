import ticketStory from './LeisUI.stories';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EzActionsButton } from './EzActionsButton';
import { EzCheck } from './EzCheck';
import { EzClassicInput } from './EzClassicInput';
import { EzClassicTextArea } from './EzClassicTextArea';
import { EzDateInput } from './EzDateInput';
import { EzMultiSelect } from './EzMultiSelect';
import { EzTextArea } from './EzTextArea';
import { EzTextInput } from './EzTextInput';

describe('Proximidade e área de interação', () => {
  const fields = {
    EzCheck,
    EzClassicInput,
    EzClassicTextArea,
    EzDateInput,
    EzMultiSelect,
    EzTextArea,
    EzTextInput,
  };
  for (const [name, Field] of Object.entries(fields)) {
    it(
      name + ' associa a orientação visível e mantém a descrição externa',
      () => {
        render(
          <>
            <span id="contexto">Cadastro</span>
            <Field
              label="Contato"
              message="Somente para retorno"
              aria-describedby="contexto"
            />
          </>,
        );
        expect(screen.getByLabelText('Contato')).toHaveAccessibleDescription(
          'Cadastro Somente para retorno',
        );
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      },
    );
  }
  it('clicar em cada rótulo clássico leva ao campo correto sem id manual', async () => {
    const user = userEvent.setup();
    render(
      <>
        <EzClassicInput label="Nome" required />
        <EzClassicTextArea label="Notas" required />
      </>,
    );
    for (const label of ['Nome', 'Notas']) {
      await user.click(screen.getByText(label));
      expect(screen.getByRole('textbox', { name: label })).toHaveFocus();
    }
  });
});

describe('Escolhas secundárias', () => {
  const actions = [
    { label: 'Editar' },
    { label: 'Bloqueado', disabled: true },
    { label: 'Copiar' },
  ];
  it('abre pelas setas, pula itens indisponíveis e retorna ao gatilho', async () => {
    const user = userEvent.setup();
    render(<EzActionsButton actions={actions} />);
    const trigger = screen.getByRole('button');
    await user.tab();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menu', { name: 'Ações' })).toHaveAttribute(
      'id',
      trigger.getAttribute('aria-controls'),
    );
    expect(screen.getByText('Copiar')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByText('Editar')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByText('Copiar')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByText('Editar')).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByText('Copiar')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(trigger).toHaveFocus();
  });
  it('Tab sai do menu sem executar uma ação', async () => {
    const user = userEvent.setup();
    render(
      <>
        <EzActionsButton actions={actions} />
        <button>Próximo</button>
      </>,
    );
    await user.click(screen.getByText('Ações'));
    expect(screen.getByText('Editar')).toHaveFocus();
    await user.tab();
    expect(screen.getByText('Próximo')).toHaveFocus();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
  it('Enter executa uma vez e restaura o foco para continuar', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<EzActionsButton actions={[{ label: 'Editar', onClick }]} />);
    await user.tab();
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button')).toHaveFocus();
  });
});

it('reposiciona o menu se a quebra de linha deslocar o gatilho para a esquerda', async () => {
  const user = userEvent.setup();
  const measure = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(-72, 160, 224, 130));
  try {
    render(<EzActionsButton actions={[{ label: 'Editar' }]} />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByRole('menu').style.transform).toBe('translateX(80px)');
  } finally {
    measure.mockRestore();
  }
});

it('preserva uma referência existente à dica sem anunciá-la duas vezes', () => {
  render(
    <EzTextInput
      id="nome"
      label="Nome"
      message="Opcional"
      aria-describedby="externo nome-message"
    />,
  );
  expect(screen.getByLabelText('Nome')).toHaveAttribute(
    'aria-describedby',
    'externo nome-message',
  );
});

it('mantém a largura e as colunas responsivas do Novo Chamado na demonstração', () => {
  const Example = ticketStory.component;
  render(<Example failOnce={false} />);
  const title = screen.getByRole('heading', { name: 'Novo chamado' });
  expect(title.closest('[class*="max-w-"]')).toBeNull();
  const grid = screen.getByRole('group', {
    name: 'Quem solicita',
  }).parentElement;
  expect(grid).toHaveClass('grid-cols-1', 'md:grid-cols-2', 'xl:grid-cols-4');
  for (const label of ['Mesa', 'Solicitante', 'Prioridade']) {
    expect(grid).toContainElement(screen.getByText(label));
  }
  expect(screen.getByRole('button', { name: 'Enviar chamado' })).toHaveClass(
    'w-full',
    'sm:w-auto',
  );
});

it('usa a classificação real do chamado com busca de cliente, mesa e solicitante', async () => {
  const user = userEvent.setup();
  const Example = ticketStory.component;
  render(<Example failOnce={false} />);
  const client = screen.getByPlaceholderText('Buscar cliente...');
  expect(client).toHaveAttribute('id', 'ticket-organization');
  await user.type(client, 'norte');
  await user.click(screen.getByText('Filial Norte'));
  expect(client).toHaveValue('Filial Norte');
  const desk = screen.getByRole('combobox', { name: 'Mesa' });
  await user.type(desk, 'nanc');
  await user.keyboard('{Enter}');
  expect(document.getElementById('ticket-service-desk')).toHaveValue(
    'financeiro',
  );
  expect(screen.getByPlaceholderText('Buscar usuário...')).toHaveAttribute(
    'id',
    'ticket-requester',
  );
  expect(
    screen.getByRole('combobox', { name: 'Prioridade' }),
  ).toHaveTextContent('Média');
});

it('nomeia os mesmos grupos no exemplo de envio', () => {
  const Example = ticketStory.component;
  render(<Example failOnce={false} />);
  for (const name of ['Quem solicita', 'Atendimento', 'Detalhes do chamado']) {
    expect(screen.getByRole('group', { name })).toBeVisible();
  }
});
