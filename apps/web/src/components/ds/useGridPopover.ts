import { type KeyboardEvent, useEffect, useLayoutEffect, useRef } from 'react';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';
import { useFocusTrap } from '../../hooks/useFocusTrap';

// Os dois painéis são portais. A posição precisa seguir a coluna, inclusive
// quando só a tabela rola ou o teclado virtual reduz a janela visível.
export function useGridPopover(
  trigger: HTMLElement | null | undefined,
  dismiss: () => void,
  kind: 'filter' | 'menu',
) {
  const ref = useRef<HTMLDivElement>(null);
  function close() {
    trigger?.focus({ preventScroll: true });
    dismiss();
  }
  useEscapeLayer(close);
  const trap = useFocusTrap(ref, kind === 'filter');

  useLayoutEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const viewport = window.visualViewport;
    function layout() {
      if (!panel) return;
      const rect = trigger?.getBoundingClientRect();
      const left = (viewport?.offsetLeft ?? 0) + 8;
      const top = (viewport?.offsetTop ?? 0) + 8;
      const width = (viewport?.width ?? window.innerWidth) - 16;
      const height = (viewport?.height ?? window.innerHeight) - 16;
      panel.style.maxWidth = width + 'px';
      panel.style.maxHeight = height + 'px';
      const bounds = panel.getBoundingClientRect();
      const right = Math.min(rect?.right ?? left + width, left + width);
      const below = (rect?.bottom ?? top) + 6;
      const above = (rect?.top ?? top) - bounds.height - 6;
      panel.style.left = Math.max(left, right - bounds.width) + 'px';
      panel.style.top =
        Math.max(
          top,
          below + bounds.height <= top + height
            ? below
            : above >= top
              ? above
              : top + height - bounds.height,
        ) + 'px';
    }
    layout();
    const target = kind === 'menu' ? 'button' : 'input[type=text]';
    panel.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(layout);
    observer?.observe(panel);
    window.addEventListener('resize', layout);
    window.addEventListener('scroll', layout, true);
    viewport?.addEventListener('resize', layout);
    viewport?.addEventListener('scroll', layout);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', layout);
      window.removeEventListener('scroll', layout, true);
      viewport?.removeEventListener('resize', layout);
      viewport?.removeEventListener('scroll', layout);
    };
  }, [kind, trigger]);

  useEffect(() => {
    function outside(event: MouseEvent) {
      const target = event.target as Node;
      if (!ref.current?.contains(target) && !trigger?.contains(target))
        dismiss();
    }
    document.addEventListener('mousedown', outside);
    return () => document.removeEventListener('mousedown', outside);
  }, [trigger, dismiss]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (kind === 'filter') {
      if (
        event.key === 'Escape' &&
        event.target instanceof HTMLInputElement &&
        event.target.type === 'text' &&
        !event.target.value
      ) {
        event.preventDefault();
        close();
      } else trap(event);
      return;
    }
    if (event.key === 'Tab') {
      close();
      return;
    }
    const items = Array.from(
      event.currentTarget.querySelectorAll('button:not(:disabled)'),
    );
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = new Map([
      ['Home', 0],
      ['End', items.length - 1],
      ['ArrowUp', index - 1],
      ['ArrowDown', index + 1],
    ]).get(event.key);
    if (next === undefined) return;
    event.preventDefault();
    (items[(next + items.length) % items.length] as HTMLElement)?.focus();
  }
  return { ref, onKeyDown, close };
}
