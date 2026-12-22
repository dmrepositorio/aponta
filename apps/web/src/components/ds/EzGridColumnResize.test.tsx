import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
import { EzEntityGrid } from './EzEntityGrid';

function setup() {
  const save = vi.fn();
  render(
    <EzEntityGrid
      tableLabel="Clientes"
      columns={[
        { accessorKey: 'name', header: 'Nome', size: 165 },
        { accessorKey: 'status', header: 'Status', size: 115 },
      ]}
      data={[{ name: 'Aurora', status: 'Ativo' }]}
      onColumnSizingChange={save}
    />,
  );
  const [name, status] = screen.getAllByRole('columnheader');
  // jsdom não distribui o espaço livre de uma tabela de largura total.
  vi.spyOn(name, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 0, 325, 40),
  );
  vi.spyOn(status, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(325, 0, 285, 40),
  );
  return {
    save,
    name,
    status,
    handle: screen.getByTestId('ez-entity-grid-resize-handle-name'),
  };
}
it('a divisória impede o arraste nativo e encerra o gesto ao soltar', () => {
  const { handle, name, save } = setup();
  const allowed = fireEvent.mouseDown(handle, { clientX: 320 });
  fireEvent.mouseMove(document, { clientX: 400 });
  fireEvent.mouseUp(document, { clientX: 400 });
  save.mockClear();
  fireEvent.mouseMove(document, { clientX: 490 });
  expect(save).not.toHaveBeenCalled();
  expect(handle).not.toHaveAttribute('data-resizing');
  expect(name).not.toHaveAttribute('aria-sort');
  expect(allowed).toBe(false);
});
it('usa a largura visível e preserva as vizinhas ao aumentar e reduzir', () => {
  const { handle, name, status, save } = setup();
  fireEvent.mouseDown(handle, { clientX: 320 });
  fireEvent.mouseMove(document, { clientX: 400 });
  expect(name).toHaveStyle({ width: '405px' });
  expect(status).toHaveStyle({ width: '285px' });
  fireEvent.mouseUp(document, { clientX: 260 });
  expect(save).toHaveBeenLastCalledWith({ name: 265, status: 285 });
  expect(screen.getByRole('table')).toHaveClass('table-fixed');
});
it('encerra o redimensionamento se o sistema interromper o toque', () => {
  const { handle, save } = setup();
  fireEvent.touchStart(handle, { touches: [{ clientX: 320 }] });
  fireEvent.touchMove(document, { touches: [{ clientX: 340 }] });
  fireEvent.touchCancel(document);
  expect(handle).not.toHaveAttribute('data-resizing');
  expect(save).toHaveBeenLastCalledWith({ name: 345, status: 285 });
});
