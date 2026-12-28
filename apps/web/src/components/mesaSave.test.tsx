import { fireEvent, render, screen } from '@testing-library/react';
import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { MesaSaveProvider, useMesaSave } from './mesaSave';

function FailingEditor({ error }: { error: unknown }) {
  const feedback = useMesaSave(false);
  return (
    <button type="button" onClick={() => feedback.failed(error)}>
      Salvar
    </button>
  );
}

const refusal = (status: number, message: unknown) =>
  new AxiosError('x', undefined, undefined, null, {
    status,
    data: { message },
  } as AxiosResponse);

describe('aviso de gravação recusada na mesa', () => {
  it.each([
    [
      '#925',
      refusal(400, 'Estágio em uso não pode ser excluído'),
      'Estágio em uso não pode ser excluído',
    ],
    [
      '#926',
      refusal(409, 'Vínculos alterados simultaneamente; recarregue a mesa'),
      'Vínculos alterados simultaneamente; recarregue a mesa',
    ],
    [
      'validação técnica',
      refusal(400, ['name must be a string']),
      'Tente novamente.',
    ],
    [
      'erro do servidor',
      refusal(500, 'Internal server error'),
      'Tente novamente.',
    ],
  ])('%s', (_case, error, shown) => {
    render(
      <MesaSaveProvider>
        <FailingEditor error={error} />
      </MesaSaveProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText(shown)).toBeInTheDocument();
  });
});
