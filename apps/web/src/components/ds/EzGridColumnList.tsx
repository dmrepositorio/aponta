import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';

type GridColumn = { id: string; label: string };

// Filtrar as colunas permitidas antes de chamar. Preferências antigas podem
// ter ocultado tudo ou deixado visível apenas uma coluna de outro perfil.
export function resolveGridVisibility(
  columns: GridColumn[],
  saved: Record<string, boolean>,
  fallbackId: string,
) {
  if (columns.some((col) => saved[col.id] !== false)) return saved;
  const fallback = columns.find((col) => col.id === fallbackId) ?? columns[0];
  return fallback ? { ...saved, [fallback.id]: true } : saved;
}

export function EzGridColumnList({
  columns,
  visibility,
  onVisibilityChange,
  onOrderChange,
}: {
  columns: GridColumn[];
  visibility: Record<string, boolean>;
  onVisibilityChange: (next: Record<string, boolean>) => void;
  onOrderChange: (visibleIds: string[]) => void;
}) {
  const hint = useId();
  const visible = columns.filter((col) => visibility[col.id] !== false);
  const [announcement, setAnnouncement] = useState('');
  const moved = useRef<HTMLInputElement | null>(null);

  // O navegador pode perder o foco quando o React reposiciona a caixa.
  useLayoutEffect(() => {
    const input = moved.current;
    if (!input) return;
    input.focus({ preventScroll: true });
    input.scrollIntoView?.({ block: 'nearest' });
    moved.current = null;
  }, [columns]);

  function move(event: KeyboardEvent<HTMLInputElement>, col: GridColumn) {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const step =
      event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!step || !event.currentTarget.checked) return;
    event.preventDefault();
    const ids = visible.map((item) => item.id);
    const from = ids.indexOf(col.id);
    const to = from + step;
    if (to < 0 || to >= ids.length) {
      setAnnouncement(
        col.label +
          (step < 0 ? ' já é a primeira coluna.' : ' já é a última coluna.'),
      );
      return;
    }
    ids.splice(from, 1);
    ids.splice(to, 0, col.id);
    moved.current = event.currentTarget;
    onOrderChange(ids);
    setAnnouncement(`${col.label} na posição ${to + 1} de ${ids.length}`);
  }

  return (
    <>
      <div className="mb-1 border-b border-gray-200 px-1 pb-2 text-xs leading-4 text-gray-600">
        <p id={hint}>
          Para mover uma coluna marcada, use{' '}
          <strong>Alt + seta para cima ou para baixo</strong>.
        </p>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {columns.map((col) => {
          const checked = visibility[col.id] !== false;
          const locked = checked && visible.length === 1;
          return (
            <label
              key={col.id}
              className="flex min-h-8 [@media(pointer:coarse)]:min-h-11 items-center gap-2 rounded-control px-1 py-1 text-[13px] hover:bg-gray-80 focus-within:bg-brand-50"
            >
              <input
                type="checkbox"
                className="ez-focus accent-brand-700"
                checked={checked}
                disabled={locked}
                aria-describedby={checked ? hint : undefined}
                aria-keyshortcuts={
                  checked ? 'Alt+ArrowUp Alt+ArrowDown' : undefined
                }
                onKeyDown={(event) => move(event, col)}
                onChange={(event) => {
                  if (locked) return;
                  setAnnouncement('');
                  onVisibilityChange({
                    ...visibility,
                    [col.id]: event.target.checked,
                  });
                }}
              />
              {col.label}
            </label>
          );
        })}
      </div>
      <p
        role="status"
        className="mt-1 border-t border-gray-200 px-1 pt-2 text-xs font-medium leading-4 text-gray-700"
      >
        {visible.length === 1
          ? 'Mantenha pelo menos uma coluna visível.'
          : announcement ||
            `${visible.length} de ${columns.length} colunas visíveis`}
      </p>
    </>
  );
}
