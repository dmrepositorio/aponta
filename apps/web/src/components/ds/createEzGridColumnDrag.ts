// Arrastar o cabeçalho para reordenar colunas (issue 678). Sem hooks: o componente cria os tratadores
// a cada render, como antes.
import type { Table } from '@tanstack/react-table';
import type { EzGridLocalState } from './useEzGridLocalState';

export function createEzGridColumnDrag<T>({
  enableColumnReorder,
  dragOverColId,
  setDragOverColId,
  draggedColId,
  setDraggedColId,
  table,
  setColumnOrderState,
  onColumnOrderChange,
}: Pick<
  EzGridLocalState,
  | 'dragOverColId'
  | 'setDragOverColId'
  | 'draggedColId'
  | 'setDraggedColId'
  | 'setColumnOrderState'
> & {
  enableColumnReorder: boolean;
  table: Table<T>;
  onColumnOrderChange?: (newOrder: string[]) => void;
}) {
  const handleDragStart = (e: React.DragEvent, colId: string) => {
    setDraggedColId(colId);
    e.dataTransfer.setData('text/plain', colId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, colId: string) => {
    if (
      enableColumnReorder &&
      colId !== '__rowNumber__' &&
      colId !== 'select'
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverColId !== colId) {
        setDragOverColId(colId);
      }
    }
  };

  const handleDrop = (e: React.DragEvent, targetColId: string) => {
    e.preventDefault();
    setDragOverColId(null);
    const sourceColId = e.dataTransfer.getData('text/plain') || draggedColId;
    setDraggedColId(null);
    if (!sourceColId || sourceColId === targetColId) return;
    if (targetColId === '__rowNumber__' || targetColId === 'select') return;

    const currentOrder = table.getAllLeafColumns().map((c) => c.id);
    const sourceIndex = currentOrder.indexOf(sourceColId);
    const targetIndex = currentOrder.indexOf(targetColId);
    if (sourceIndex === -1 || targetIndex === -1) return;

    const nextOrder = [...currentOrder];
    nextOrder.splice(sourceIndex, 1);
    nextOrder.splice(targetIndex, 0, sourceColId);

    setColumnOrderState(nextOrder);
    onColumnOrderChange?.(nextOrder);
  };

  const handleDragEnd = () => {
    setDraggedColId(null);
    setDragOverColId(null);
  };

  return { handleDragStart, handleDragOver, handleDrop, handleDragEnd };
}
