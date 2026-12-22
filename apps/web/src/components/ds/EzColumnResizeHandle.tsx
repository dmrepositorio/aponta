import { useEffect, useRef, useState } from 'react';
import { cn } from './utils';
type Widths = Record<string, number>;

// A tabela ocupa a largura disponível até a primeira edição. O navegador
// distribui o espaço extra, por isso o tamanho configurado não é o ponto de partida.
export function EzColumnResizeHandle({
  id,
  columnIds,
  sizing,
  initialSize = 150,
  minSize = 0,
  maxSize = Infinity,
  onResize,
  onCommit,
}: {
  id: string;
  columnIds: string[];
  sizing: Widths;
  initialSize?: number;
  minSize?: number;
  maxSize?: number;
  onResize: (widths: Widths) => void;
  onCommit?: (widths: Widths) => void;
}) {
  const [resizing, setResizing] = useState(false);
  const cleanup = useRef<() => void>(undefined);
  useEffect(() => () => cleanup.current?.(), []);
  function startResize(event: React.MouseEvent | React.TouchEvent) {
    if ('touches' in event) {
      if (event.touches.length !== 1) return;
    } else {
      if (event.button !== 0) return;
      // Sem isto o navegador arrasta o th pai e deixa de emitir mouseup.
      event.preventDefault();
    }
    event.stopPropagation();
    const row = event.currentTarget.closest('tr');
    if (!row) return;
    const origin =
      'touches' in event ? event.touches[0].clientX : event.clientX;
    const widths = { ...sizing };
    columnIds.forEach((key, index) => {
      const width = row.cells[index]?.getBoundingClientRect().width;
      if (width) widths[key] = width;
    });
    const initial = widths[id] ?? initialSize;
    // Reserve espaço para os controles sem alargar colunas já compactas.
    const min = Math.max(minSize, Math.min(initial, 128));
    let latest: Widths | undefined;
    let previous = initial;
    function resize(x: number) {
      const width = Math.max(min, Math.min(maxSize, initial + x - origin));
      if (previous === width) return;
      previous = width;
      latest = { ...widths, [id]: width };
      onResize(latest);
    }
    const doc = row.ownerDocument;
    const moveMouse = (e: MouseEvent) => resize(e.clientX);
    const releaseMouse = (e: MouseEvent) => {
      resize(e.clientX);
      finish();
    };
    const moveTouch = (e: TouchEvent) => {
      if (e.touches.length === 1) resize(e.touches[0].clientX);
    };
    function finish() {
      cleanup.current?.();
      if (latest) onCommit?.(latest);
      setResizing(false);
    }
    cleanup.current?.();
    const controller = new AbortController();
    const options = { signal: controller.signal };
    cleanup.current = () => controller.abort();
    if ('touches' in event) {
      doc.addEventListener('touchmove', moveTouch, options);
      doc.addEventListener('touchend', finish, options);
      doc.addEventListener('touchcancel', finish, options);
    } else {
      doc.addEventListener('mousemove', moveMouse, options);
      doc.addEventListener('mouseup', releaseMouse, options);
    }
    doc.defaultView?.addEventListener('blur', finish, options);
    setResizing(true);
  }
  return (
    <div
      onPointerDown={(event) => {
        if (event.button === 0)
          event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onMouseDown={startResize}
      onTouchStart={startResize}
      onClick={(e) => e.stopPropagation()}
      data-testid={`ez-entity-grid-resize-handle-${id}`}
      data-resizing={resizing ? 'true' : undefined}
      className={cn(
        'absolute top-0 right-0 h-full w-2 cursor-col-resize select-none touch-none z-20 border-r border-gray-300 hover:bg-brand-300/50',
        resizing && 'bg-brand-500/60',
      )}
    />
  );
}
