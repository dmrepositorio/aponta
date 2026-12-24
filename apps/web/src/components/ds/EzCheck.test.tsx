import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EzCheck } from './EzCheck';

describe('EzCheck', () => {
  it.each([false, true])(
    'preserva o traço do SVG com seleção parcial %s',
    (mixed) => {
      const { container } = render(
        <EzCheck
          checked={!mixed}
          indeterminate={mixed}
          readOnly
          label="Ativa"
        />,
      );
      const mark = container.querySelector('svg');
      expect(mark).toHaveAttribute('stroke', 'currentColor');
      expect(
        mark?.querySelector(mixed ? 'line' : 'polyline'),
      ).toBeInTheDocument();
    },
  );

  it('renders correctly', () => {
    render(<EzCheck data-testid="check" />);
    const checkbox = screen.getByTestId('check');
    expect(checkbox).toBeInTheDocument();
    expect(checkbox).toHaveAttribute('type', 'checkbox');
  });

  it('renders a label if provided', () => {
    render(<EzCheck id="opt-1" label="Accept terms" />);
    expect(screen.getByText('Accept terms')).toBeInTheDocument();
  });

  it('fires onChange event when clicked', async () => {
    const onChangeMock = vi.fn();
    render(<EzCheck data-testid="check" onChange={onChangeMock} />);
    const checkbox = screen.getByTestId('check');

    await userEvent.click(checkbox);
    expect(onChangeMock).toHaveBeenCalledTimes(1);
    expect(checkbox).toBeChecked();
  });

  it('reflects checked value when passed as prop', () => {
    render(<EzCheck data-testid="check" checked readOnly />);
    expect(screen.getByTestId('check')).toBeChecked();
  });

  it('applies disabled state correctly', () => {
    render(<EzCheck data-testid="check" disabled label="Disabled Option" />);
    const checkbox = screen.getByTestId('check');
    expect(checkbox).toBeDisabled();

    // The visual wrapper applies opacity class for disabled
    const labelWrapper = screen.getByText('Disabled Option').closest('label');
    expect(labelWrapper).toHaveClass('opacity-60');
  });

  it('applies error styling when hasError is true', () => {
    render(<EzCheck data-testid="check" hasError label="Error text" />);
    const checkbox = screen.getByTestId('check');
    expect(checkbox).toHaveClass('border-red-600');

    const labelSpan = screen.getByText('Error text');
    expect(labelSpan).toHaveClass('text-red-700');
  });

  it('uses the shared focus indicator', () => {
    render(<EzCheck data-testid="check" />);
    const checkbox = screen.getByTestId('check');
    expect(checkbox).toHaveClass('ez-focus');
    expect(checkbox.className).not.toContain('focus:outline-none');
    expect(checkbox.className).not.toContain('ring-brand-200');
  });

  it('define a propriedade indeterminate do input (selecionar todos)', () => {
    render(<EzCheck data-testid="check" indeterminate label="Todos" />);
    const checkbox = screen.getByTestId('check') as HTMLInputElement;
    expect(checkbox.indeterminate).toBe(true);
    expect(checkbox).toHaveAttribute('aria-checked', 'mixed');
  });

  it('limpa indeterminate quando a prop volta a false', () => {
    const { rerender } = render(
      <EzCheck data-testid="check" indeterminate readOnly />,
    );
    rerender(<EzCheck data-testid="check" indeterminate={false} readOnly />);
    expect(
      (screen.getByTestId('check') as HTMLInputElement).indeterminate,
    ).toBe(false);
  });

  it('associa a mensagem de erro por aria-describedby com ícone e aria-invalid', () => {
    render(
      <EzCheck
        id="aceite"
        label="Aceito"
        hasError
        message="Aceite os termos"
      />,
    );
    const checkbox = screen.getByRole('checkbox');
    expect(checkbox).toHaveAccessibleDescription('Aceite os termos');
    expect(checkbox).toHaveAttribute('aria-invalid', 'true');
    expect(
      screen.getByText('Aceite os termos').parentElement?.querySelector('svg'),
    ).not.toBeNull();
  });

  it('mantém o aria-describedby do consumidor junto da mensagem', () => {
    render(
      <>
        <span id="dica">Dica extra</span>
        <EzCheck
          label="Aceito"
          hasError
          message="Erro"
          aria-describedby="dica"
        />
      </>,
    );
    expect(screen.getByRole('checkbox')).toHaveAccessibleDescription(
      'Dica extra Erro',
    );
  });
});
