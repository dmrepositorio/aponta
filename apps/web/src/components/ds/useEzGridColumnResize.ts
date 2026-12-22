import { useEffect, useRef, useState } from 'react';
import type { Header } from '@tanstack/react-table';

// A tabela ocupa a largura disponível até a primeira edição. O navegador
// distribui o espaço extra, por isso o tamanho configurado não é o ponto de partida.
export function useEzGridColumnResize<T>(
  header: Header<T, unknown>,
  headers: Header<T, unknown>[],
) {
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
    const { column, table } = header.getContext();
    const widths = { ...table.getState().columnSizing };
    headers.forEach((item, index) => {
      const width = row.cells[index]?.getBoundingClientRect().width;
      if (width) widths[item.column.id] = width;
    });
    const initial = widths[column.id] ?? column.getSize();
    // Reserve espaço para os controles sem alargar colunas já compactas.
    const min = Math.max(column.columnDef.minSize ?? 0, Math.min(initial, 128));
    const max = column.columnDef.maxSize ?? Infinity;
    let previous = initial;
    function resize(x: number) {
      const width = Math.max(min, Math.min(max, initial + x - origin));
      if (previous === width) return;
      previous = width;
      table.setColumnSizing({ ...widths, [column.id]: width });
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
  return { startResize, resizing };
}
