import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { EzEntityGrid } from './EzEntityGrid';

const columns = ['Nome', 'Status', 'Usuários'].map((header) => ({
  header,
  accessorKey: header,
}));
const rows = [{ Nome: 'Aurora', Status: 'Ativo', Usuários: 7 }];
const header = (name: string) => screen.getByRole('columnheader', { name });
const titles = () =>
  screen.getAllByRole('columnheader').map((el) => el.textContent);
const values = () => screen.getAllByRole('cell').map((el) => el.textContent);

function drag(from: string, to: string, x: number) {
  const source = header(from);
  const target = header(to);
  const dataTransfer = { setData: vi.fn(), getData: () => from };
  // jsdom não mede as células nem implementa DragEvent.
  vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(100, 0, 100, 40),
  );
  function send(type: string) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
    });
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
    fireEvent(target, event);
  }
  fireEvent.dragStart(source, { dataTransfer });
  send('dragover');
  const side = target.getAttribute('data-drop-side');
  send('drop');
  fireEvent.dragEnd(source, { dataTransfer });
  return side;
}

it('move os títulos com as células e indica a borda de inserção a cada arraste', () => {
  const save = vi.fn();
  render(
    <EzEntityGrid
      tableLabel="Clientes"
      columns={columns}
      data={rows}
      onColumnOrderChange={save}
    />,
  );
  const side = drag('Nome', 'Usuários', 180);
  expect(values()).toEqual(['Ativo', '7', 'Aurora']);
  expect(titles()).toEqual(['Status', 'Usuários', 'Nome']);
  expect(side).toBe('after');
  expect(drag('Nome', 'Status', 180)).toBe('after');
  expect(values()).toEqual(['Ativo', 'Aurora', '7']);
  expect(drag('Status', 'Usuários', 120)).toBe('before');
  expect(titles()).toEqual(['Nome', 'Status', 'Usuários']);
  expect(values()).toEqual(['Aurora', 'Ativo', '7']);
  expect(save).toHaveBeenCalledTimes(3);
  expect(save).toHaveBeenLastCalledWith(titles());
  expect(document.querySelector('[data-drop-side]')).toBeNull();
});

it('não grava uma mudança para a mesma posição ou sobre uma coluna fixa', () => {
  const save = vi.fn();
  render(
    <EzEntityGrid
      tableLabel="Clientes"
      columns={columns}
      data={rows}
      pinnedColumns={{ left: ['Nome'] }}
      onColumnOrderChange={save}
    />,
  );
  drag('Status', 'Usuários', 110);
  drag('Usuários', 'Nome', 110);
  expect(save).not.toHaveBeenCalled();
  expect(header('Nome')).toHaveAttribute('draggable', 'false');
});

it('acompanha preferências carregadas após a montagem e mantém as colunas ocultas', () => {
  const props = {
    tableLabel: 'Clientes',
    columns,
    data: rows,
    initialColumnVisibility: { Status: false },
  };
  const { rerender } = render(<EzEntityGrid {...props} />);
  rerender(
    <EzEntityGrid {...props} columnOrder={['Usuários', 'Status', 'Nome']} />,
  );
  expect(titles()).toEqual(['Usuários', 'Nome']);
  expect(values()).toEqual(['7', 'Aurora']);
});

it('sinaliza já na entrada e não apaga o novo destino ao sair do anterior', () => {
  render(<EzEntityGrid tableLabel="Clientes" columns={columns} data={rows} />);
  const dataTransfer = { setData: vi.fn() };
  const source = header('Nome');
  const first = header('Status');
  const last = header('Usuários');
  fireEvent.dragStart(source, { dataTransfer });
  fireEvent.dragOver(first, { dataTransfer });
  fireEvent.dragEnter(last, { dataTransfer });
  fireEvent.dragLeave(first, { dataTransfer });
  expect(last).toHaveAttribute('data-drop-side');
  fireEvent.dragEnd(source, { dataTransfer });
  expect(last).not.toHaveAttribute('data-drop-side');
  expect(titles()).toEqual(['Nome', 'Status', 'Usuários']);
});
