// Arrastar o cabeçalho para reordenar colunas (issue 678).
import type { Table } from '@tanstack/react-table';
import type { EzGridLocalState } from './useEzGridLocalState';

function insertionSide(event: React.DragEvent) {
  const { left, width } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left + width / 2 ? 'before' : 'after';
}

export function createEzGridColumnDrag<T>({
  enableColumnReorder,
  dropTarget,
  setDropTarget,
  draggedColId,
  setDraggedColId,
  table,
}: Pick<
  EzGridLocalState,
  'dropTarget' | 'setDropTarget' | 'draggedColId' | 'setDraggedColId'
> & {
  enableColumnReorder: boolean;
  table: Table<T>;
}) {
  const handleDragStart = (event: React.DragEvent, id: string) => {
    setDraggedColId(id);
    event.dataTransfer.setData('text/plain', id);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (event: React.DragEvent, id: string) => {
    if (!enableColumnReorder || !draggedColId || draggedColId === id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const side = insertionSide(event);
    if (dropTarget?.id !== id || dropTarget.side !== side) {
      setDropTarget({ id, side });
    }
  };

  const handleDragEnd = () => {
    setDraggedColId(null);
    setDropTarget(null);
  };

  const handleDrop = (event: React.DragEvent, id: string) => {
    event.preventDefault();
    handleDragEnd();
    if (!enableColumnReorder || !draggedColId || draggedColId === id) return;

    // Retirar a origem antes de localizar a borda evita deslocar o destino ao mover para a direita.
    const order = table.getAllLeafColumns().map((column) => column.id);
    const source = order.indexOf(draggedColId);
    if (source < 0) return;
    order.splice(source, 1);
    const target = order.indexOf(id);
    if (target < 0) return;
    const position = target + (insertionSide(event) === 'after' ? 1 : 0);
    if (position === source) return;
    order.splice(position, 0, draggedColId);
    table.setColumnOrder(order);
  };

  return { handleDragStart, handleDragOver, handleDrop, handleDragEnd };
}
