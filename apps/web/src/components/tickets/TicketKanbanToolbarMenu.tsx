// Menu da barra do Kanban (Ordenar, Configurações) (issue 668; era o `ToolbarMenu`).
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useEscapeLayer } from '../../hooks/useEscapeLayer';

/** Gatilho + painel da toolbar (Ordenar, Configurações). Fecha como o
 * `EzSelect` do seletor de Mesa: Esc (devolve o foco ao botão) e `mousedown`
 * fora. Quem controla `open` mantém um menu aberto por vez. */
export function TicketKanbanToolbarMenu({
  label,
  icon,
  open,
  onOpenChange,
  children,
}: {
  label: string;
  icon: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEscapeLayer(() => {
    onOpenChange(false);
    triggerRef.current?.focus();
  }, open);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) onOpenChange(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [open, onOpenChange]);

  return (
    <div ref={rootRef} className="group/menu relative">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => onOpenChange(!open)}
        className="flex max-[721px]:gap-1 max-[721px]:px-2 max-[721px]:text-[13px] items-center gap-2 rounded-control border border-gray-200 bg-surface px-3 text-[14px] max-sm:h-11 sm:h-[var(--control-height-toolbar)] font-medium text-gray-700 hover:border-gray-300 hover:bg-gray-90 focus-visible:border-brand-600 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand-600"
      >
        {icon}
        {label}
        <ChevronDown
          className="h-4 w-4 shrink-0 text-gray-500"
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute left-0 group-last/menu:left-auto group-last/menu:right-0 top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-control border border-gray-200 bg-surface p-2 shadow-popover"
        >
          {children}
        </div>
      )}
    </div>
  );
}
