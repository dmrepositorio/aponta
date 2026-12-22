// Arrastar o cabeçalho para reordenar colunas (issue 678).
import { useState, type DragEvent } from 'react';

export const columnDragClass =
  'relative select-none cursor-grab active:cursor-grabbing data-[dragged=true]:opacity-40 data-[drop-side]:bg-brand-50/50 data-[drop-side]:after:absolute data-[drop-side]:after:inset-y-0 data-[drop-side]:after:z-30 data-[drop-side]:after:w-1 data-[drop-side]:after:bg-brand-600 data-[drop-side]:after:pointer-events-none data-[drop-side=before]:after:left-0 data-[drop-side=after]:after:right-0';

function insertionSide(event: DragEvent) {
  const { left, width } = event.currentTarget.getBoundingClientRect();
  return event.clientX < left + width / 2 ? 'before' : 'after';
}

export function useGridColumnDrag(
  getColumnOrder: () => string[],
  onColumnOrderChange: (ids: string[]) => void,
) {
  const [draggedColId, setDraggedColId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    id: string;
    side: 'before' | 'after';
  } | null>(null);

  const handleDragStart = (event: DragEvent, id: string) => {
    setDraggedColId(id);
    event.dataTransfer.setData('text/plain', id);
    event.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (event: DragEvent, id: string) => {
    if (!draggedColId || draggedColId === id) return;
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

  const handleDrop = (event: DragEvent, id: string) => {
    event.preventDefault();
    handleDragEnd();
    if (!draggedColId || draggedColId === id) return;

    // Retirar a origem antes de localizar a borda evita deslocar o destino ao mover para a direita.
    const order = [...getColumnOrder()];
    const source = order.indexOf(draggedColId);
    if (source < 0) return;
    order.splice(source, 1);
    const target = order.indexOf(id);
    if (target < 0) return;
    const position = target + (insertionSide(event) === 'after' ? 1 : 0);
    if (position === source) return;
    order.splice(position, 0, draggedColId);
    onColumnOrderChange(order);
  };

  return function columnDragProps(id: string, enabled = true) {
    if (!enabled) return { draggable: false };
    const showInsertion = (event: DragEvent) => handleDragOver(event, id);
    return {
      draggable: true,
      onDragStart: (event: DragEvent) => handleDragStart(event, id),
      onDragEnter: showInsertion,
      onDragOver: showInsertion,
      onDragLeave: (event: DragEvent) => {
        const next = event.relatedTarget;
        if (next instanceof Node && event.currentTarget.contains(next)) return;
        setDropTarget((current) => (current?.id === id ? null : current));
      },
      onDrop: (event: DragEvent) => handleDrop(event, id),
      onDragEnd: handleDragEnd,
      'data-dragged': draggedColId === id ? 'true' : undefined,
      'data-drop-side': dropTarget?.id === id ? dropTarget.side : undefined,
    };
  };
}
