import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

// Só o prefixo de identificação acompanha a rolagem. Uma coluna movida para
// depois de Cliente, por exemplo, continua no lugar escolhido pelo atendente.
export function useFrozenTicketColumns(ids: string[]) {
  const header = useRef<HTMLTableRowElement>(null);
  const [offsets, setOffsets] = useState<number[]>([]);
  const order = ids.join(',');

  useLayoutEffect(() => {
    const row = header.current;
    const region = row?.closest<HTMLElement>('[role="region"]');
    if (!row || !region || typeof ResizeObserver === 'undefined') return;
    const cells = Array.from(row.cells);
    const columns = order.split(',');
    function measure() {
      const positions: number[] = [];
      let left = 0;
      // Deixar no mínimo 240 px para comparar as colunas móveis no tablet.
      const available = region!.clientWidth - 240;
      for (const [index, cell] of cells.entries()) {
        if (!['number', 'title'].includes(columns[index])) break;
        const width = cell.getBoundingClientRect().width;
        if (!width || left + width > available) break;
        positions.push(left);
        left += width;
      }
      region!.style.scrollPaddingLeft = left + 'px';
      setOffsets((prev) =>
        prev.length === positions.length &&
        prev.every((x, i) => x === positions[i])
          ? prev
          : positions,
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    cells.slice(0, 2).forEach((cell) => observer.observe(cell));
    return () => {
      observer.disconnect();
      region.style.removeProperty('scroll-padding-left');
    };
  }, [order]);

  function frozenStyle(index: number): CSSProperties | undefined {
    if (offsets[index] === undefined) return;
    return {
      position: 'sticky',
      left: offsets[index],
      zIndex: 1,
      backgroundColor: 'inherit',
    };
  }
  return { header, frozenStyle };
}
