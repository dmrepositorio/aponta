import { useLayoutEffect, useRef } from 'react';

// O teclado virtual pode reduzir a área visível sem mudar a altura do documento.
export function useSelectorList<T extends HTMLElement>(
  open: boolean,
  compact = false,
) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const list = ref.current;
    const anchor = list?.parentElement;
    if (!open || !list || !anchor) return;
    const viewport = window.visualViewport;
    const reposition = () => {
      const bounds = anchor.getBoundingClientRect();
      // No seletor compacto a largura do botão depende só da escolha atual.
      // Reserve espaço para o indicador e a barra de rolagem sem mover o botão.
      if (compact) {
        const left = (viewport?.offsetLeft ?? 0) + 8;
        const availableWidth = Math.max(
          0,
          (viewport?.width ?? window.innerWidth) - 16,
        );
        const width = Math.min(Math.max(bounds.width, 192), availableWidth);
        const x = Math.max(
          left,
          Math.min(bounds.left, left + availableWidth - width),
        );
        list.style.width = width + 'px';
        list.style.left = x - bounds.left + 'px';
      }
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      // Reserve a margem entre campo e lista e uma folga junto à borda.
      const above = bounds.top - top - 12;
      const below = bottom - bounds.bottom - 12;
      const desired = Math.min(list.scrollHeight + 2, 240);
      const upward = below < desired && above > below;
      const available = upward ? above : below;
      list.style.top = upward ? '' : '100%';
      list.style.bottom = upward ? '100%' : '';
      list.style.marginBlock = upward ? '0 0.25rem' : '';
      list.style.maxHeight = available > 0 ? `min(15rem, ${available}px)` : '';
    };
    reposition();
    const observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(reposition);
    observer?.observe(anchor);
    observer?.observe(list);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    viewport?.addEventListener('resize', reposition);
    viewport?.addEventListener('scroll', reposition);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      viewport?.removeEventListener('resize', reposition);
      viewport?.removeEventListener('scroll', reposition);
    };
  }, [open, compact]);
  return ref;
}
