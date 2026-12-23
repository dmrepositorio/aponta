import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
} from 'react';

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
    const measure = () => {
      const positions: number[] = [];
      let left = 0;
      // No tablet com menu aberto, reservar ao menos 128 px e um quarto da região para rolagem.
      const available =
        region.clientWidth - Math.max(128, region.clientWidth / 4);
      for (const [index, cell] of cells.entries()) {
        if (!['number', 'title'].includes(columns[index])) break;
        const width = cell.getBoundingClientRect().width;
        if (!width || left + width > available) break;
        positions.push(left);
        left += width;
      }
      region.style.scrollPaddingLeft = left + 'px';
      setOffsets((prev) =>
        prev.length === positions.length &&
        prev.every((x, i) => x === positions[i])
          ? prev
          : positions,
      );
    };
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
  // O navegador considera visível um botão que ficou atrás do bloco fixo.
  function revealFocus({ target }: FocusEvent<HTMLTableRowElement>) {
    const row = header.current;
    const region = row?.closest<HTMLElement>('[role="region"]');
    const cell = target.closest('th');
    if (
      !row ||
      !region ||
      !cell ||
      cell.cellIndex < offsets.length ||
      !target.matches(':focus-visible')
    )
      return;
    const bounds = region.getBoundingClientRect();
    const left =
      row.cells[offsets.length - 1]?.getBoundingClientRect().right ??
      bounds.left;
    const button = target.getBoundingClientRect();
    if (button.left < left + 4)
      region.scrollLeft -= Math.ceil(left + 4 - button.left);
    else if (button.right > bounds.right - 4)
      region.scrollLeft += Math.ceil(button.right - bounds.right + 4);
  }
  return { header, frozenStyle, revealFocus };
}
