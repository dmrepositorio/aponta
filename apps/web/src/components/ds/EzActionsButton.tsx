import {
  ButtonHTMLAttributes,
  forwardRef,
  KeyboardEvent,
  ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { cn, fieldHeight } from './utils';
import { useSelectorList } from './useSelectorList';
import { ChevronDown } from 'lucide-react';

export interface EzActionsButtonAction {
  /**
   * Label of the secondary action (e.g. "Editar", "Excluir", "Duplicar").
   */
  label: ReactNode;
  /**
   * Optional icon rendered before the label.
   */
  icon?: ReactNode;
  /**
   * Handler fired when the action is clicked. The menu closes automatically.
   */
  onClick?: () => void;
  /**
   * Disables this specific action.
   */
  disabled?: boolean;
  /**
   * Applies destructive (red) styling, e.g. for "Excluir".
   */
  danger?: boolean;
}

export interface EzActionsButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'title'
> {
  /**
   * Text label of the main trigger button.
   */
  label?: string;
  /**
   * List of secondary actions displayed in the dropdown menu.
   */
  actions: EzActionsButtonAction[];
  /**
   * Alignment of the dropdown menu relative to the trigger.
   * @default 'right'
   */
  align?: 'left' | 'right';
}

function useActionsMenu(
  disabled: boolean | undefined,
  align: EzActionsButtonProps['align'],
) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const menuId = useId();
  const menuRef = useSelectorList<HTMLDivElement>(isOpen && !disabled);
  const openAtEnd = useRef(false);
  const trigger = () =>
    containerRef.current?.querySelector<HTMLButtonElement>(
      'button[aria-haspopup]',
    );
  const availableItems = () =>
    Array.from(
      containerRef.current?.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:enabled',
      ) ?? [],
    );

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!isOpen || !menu) return;
    // A posição do gatilho pode mudar quando a barra quebra em duas linhas.
    const fitMenu = () => {
      menu.style.transform = '';
      const bounds = menu.getBoundingClientRect();
      const shift = Math.max(
        8 - bounds.left,
        Math.min(0, window.innerWidth - 8 - bounds.right),
      );
      if (shift) menu.style.transform = `translateX(${shift}px)`;
    };
    fitMenu();
    window.addEventListener('resize', fitMenu);
    return () => window.removeEventListener('resize', fitMenu);
  }, [isOpen, align, menuRef]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    if (disabled) {
      setIsOpen(false);
      return;
    }
    const items = availableItems();
    items[openAtEnd.current ? items.length - 1 : 0]?.focus();
  }, [isOpen, disabled]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [isOpen]);

  const closeMenu = () => {
    setIsOpen(false);
    trigger()?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.defaultPrevented) return;
    if (!isOpen) {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      openAtEnd.current = e.key === 'ArrowUp';
      setIsOpen(true);
      return;
    }
    if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault();
      closeMenu();
      return;
    }
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.preventDefault();
      closeMenu();
      return;
    }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const items = availableItems();
    if (!items.length) return;
    const current = items.indexOf(e.target as HTMLButtonElement);
    if (e.key === 'Home') items[0].focus();
    else if (e.key === 'End') items[items.length - 1].focus();
    else {
      const step = e.key === 'ArrowUp' ? -1 : 1;
      items[(current + step + items.length) % items.length].focus();
    }
  };

  const toggleMenu = () => {
    openAtEnd.current = false;
    setIsOpen((prev) => !prev);
  };
  return {
    containerRef,
    menuId,
    menuRef,
    isOpen,
    handleKeyDown,
    closeMenu,
    toggleMenu,
    hideMenu: () => setIsOpen(false),
  };
}

/**
 * Aponta DS Actions Button (inspired by @sankhyalabs/ezui)
 * A button that opens a dropdown menu with secondary actions (Editar/Excluir/Duplicar).
 */
export const EzActionsButton = forwardRef<
  HTMLButtonElement,
  EzActionsButtonProps
>(
  (
    {
      label = 'Ações',
      actions,
      align = 'right',
      className,
      disabled,
      ...props
    },
    ref,
  ) => {
    const {
      containerRef,
      menuId,
      menuRef,
      isOpen,
      handleKeyDown,
      closeMenu,
      toggleMenu,
      hideMenu,
    } = useActionsMenu(disabled, align);

    return (
      <div
        className="relative inline-block text-left"
        ref={containerRef}
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) hideMenu();
        }}
      >
        <button
          ref={ref}
          type="button"
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={isOpen && !disabled}
          aria-controls={isOpen && !disabled ? menuId : undefined}
          onClick={toggleMenu}
          className={cn(
            'inline-flex items-center gap-2 px-4 rounded-[12px] border text-[14px] font-medium transition-colors',
            'bg-transparent text-brand-700 border-gray-200 hover:bg-gray-80 hover:border-gray-90',
            'ez-focus',
            fieldHeight.standard,
            disabled && 'opacity-50 cursor-not-allowed pointer-events-none',
            className,
          )}
          {...props}
        >
          {label && <span>{label}</span>}
          <ChevronDown
            className={cn(
              'w-4 h-4 transition-transform',
              isOpen && 'rotate-180',
            )}
          />
        </button>

        {isOpen && !disabled && (
          <div
            ref={menuRef}
            role="menu"
            id={menuId}
            aria-label={props['aria-label'] ?? label}
            className={cn(
              'absolute z-50 mt-1 w-56 overflow-y-auto [overflow-wrap:anywhere] max-w-[calc(100vw-2rem)] rounded-[12px] bg-surface shadow-lg border border-gray-100 py-1 focus:outline-none',
              align === 'right'
                ? 'right-0 origin-top-right'
                : 'left-0 origin-top-left',
            )}
          >
            {actions.map((action, idx) => (
              <button
                key={idx}
                type="button"
                role="menuitem"
                tabIndex={-1}
                disabled={action.disabled}
                onClick={() => {
                  if (action.disabled) return;
                  closeMenu();
                  action.onClick?.();
                }}
                className={cn(
                  'ez-touch-target ez-focus-inset flex w-full items-center text-left px-4 py-2 text-[14px] font-medium transition-colors',
                  action.disabled
                    ? 'text-gray-300 cursor-not-allowed'
                    : action.danger
                      ? 'text-red-700 hover:bg-red-100'
                      : 'text-gray-700 hover:bg-gray-80 hover:text-gray-900',
                )}
              >
                {action.icon && (
                  <span className="mr-2 w-4 h-4 shrink-0 flex items-center justify-center">
                    {action.icon}
                  </span>
                )}
                {action.label}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  },
);

EzActionsButton.displayName = 'EzActionsButton';
