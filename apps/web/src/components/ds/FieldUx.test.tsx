import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { EzDateInput } from './EzDateInput';
import { EzTimeInput } from './EzTimeInput';
import { EzDateTimeInput } from './EzDateTimeInput';
import { EzTextInput } from './EzTextInput';
import { EzTextArea } from './EzTextArea';

it.each([EzTimeInput, EzDateTimeInput])(
  '$displayName associa cada rótulo ao campo e preserva IDs explícitos',
  async (Field) => {
    const user = userEvent.setup();
    render(
      <>
        <Field label="Início" required />
        <Field label="Fim" />
        <Field id="limite" label="Prazo" />
      </>,
    );
    const start = screen.getByLabelText(/Início/);
    expect(start).toHaveAccessibleName('Início');
    expect(start).toBeRequired();
    expect(start.id).not.toBe(screen.getByLabelText('Fim').id);
    expect(screen.getByLabelText('Prazo')).toHaveAttribute('id', 'limite');
    await user.click(screen.getByText('Início'));
    expect(start).toHaveFocus();
  },
);

it.each([EzTimeInput, EzDateTimeInput])(
  '$displayName soma erro e orientação externa',
  (Field) => {
    render(
      <>
        <p id="orientacao">Horário local.</p>
        <Field
          aria-describedby="orientacao"
          id="fim"
          label="Fim"
          hasError
          message="Escolha um horário posterior."
        />
      </>,
    );
    const input = screen.getByLabelText('Fim');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(
      'Horário local. Escolha um horário posterior.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escolha um horário posterior.',
    );
  },
);

it('mantém data e hora na escala clássica com alvo de toque', () => {
  render(<EzDateTimeInput label="Prazo" id="prazo" />);
  expect(screen.getByLabelText('Prazo')).toHaveClass(
    'ez-touch-target',
    'h-[var(--control-height-compact)]',
  );
});

it.each([
  [EzDateInput, 'Abrir calendário'],
  [EzTimeInput, 'Abrir relógio'],
] as const)(
  'permite abrir o seletor por teclado e digitar se indisponível',
  async (Field, name) => {
    const user = userEvent.setup();
    render(<Field label="Início" ref={() => undefined} />);
    const button = screen.getByRole('button', { name });
    expect(button).toHaveClass('ez-touch-target');
    button.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByLabelText('Início')).toHaveFocus();
  },
);

it.each([EzTextInput, EzTextArea])(
  '$displayName permite quebrar identificadores longos no rótulo e no erro',
  (Field) => {
    const label = 'A'.repeat(80);
    render(<Field label={label} message={'B'.repeat(80)} hasError />);
    expect(screen.getByText(label)).toHaveClass('[overflow-wrap:anywhere]');
    expect(screen.getByRole('alert')).toHaveClass('[overflow-wrap:anywhere]');
  },
);
