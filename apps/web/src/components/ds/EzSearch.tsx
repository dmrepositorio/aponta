import { useSelectorList } from './useSelectorList';
import {
  selectorList,
  selectorOption,
  selectorLabel,
  activeOption,
  clearSelection,
} from './selectorStyles';
import {
  InputHTMLAttributes,
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { fieldHeight, cn, searchKey, fieldDescriptionIds } from './utils';
import { AlertCircle, Check, ChevronDown, Search, X } from 'lucide-react';

export interface EzSearchOption {
  label: string;
  value: string | number;
}

export interface EzSearchProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'size'
> {
  label?: string;
  message?: string;
  hasError?: boolean;
  value?: string | number | null;
  onChange?: (value: string | number | null) => void;
  options?: EzSearchOption[];
  onSearchChange?: (term: string) => void;
  placeholder?: string;
}

/**
 * Aponta DS Search (Autocomplete / Combobox)
 * An input that allows searching and selecting an item from a dropdown list.
 */
export const EzSearch = forwardRef<HTMLInputElement, EzSearchProps>(
  (
    {
      label,
      message,
      hasError = false,
      value = null,
      onChange,
      options = [],
      onSearchChange,
      disabled,
      className,
      placeholder = 'Selecione ou busque...',
      id: idProp,
      onKeyDown,
      onBlur,
      onFocus,
      'aria-describedby': description,
      required,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const id = idProp ?? generatedId;
    const listId = id + '-list';
    const [active, setActive] = useState(-1);
    const [isOpen, setIsOpen] = useState(false);
    const listRef = useSelectorList<HTMLDivElement>(isOpen);
    const [searchTerm, setSearchTerm] = useState<string | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // O rótulo da escolha não é uma consulta. Reabrir mostra todas as alternativas.
    const selectedOption = options.find(
      (opt) => String(opt.value) === String(value),
    );

    useEffect(() => {
      if (!isOpen) {
        setActive(-1);
        setSearchTerm(null);
      }
    }, [isOpen]);

    // Com o foco mantido, a próxima digitação deve substituir o rótulo restaurado.
    useLayoutEffect(() => {
      if (isOpen || searchTerm !== null) return;
      const input = containerRef.current?.querySelector('input');
      if (input && input === document.activeElement) input.select();
    }, [isOpen, searchTerm, selectedOption?.label]);

    // Handle outside clicks to close the dropdown
    useEffect(() => {
      const handleOutsideClick = (e: MouseEvent) => {
        if (
          containerRef.current &&
          !containerRef.current.contains(e.target as Node)
        ) {
          setIsOpen(false);
        }
      };
      document.addEventListener('mousedown', handleOutsideClick);
      return () =>
        document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const text = e.target.value;
      setActive(0);
      setSearchTerm(text);
      setIsOpen(true);
      if (onSearchChange) {
        onSearchChange(text);
      }
    };

    const handleSelectOption = (option: EzSearchOption) => {
      onChange?.(option.value);
      setSearchTerm(null);
      setIsOpen(false);
    };

    const handleClear = (e: React.MouseEvent) => {
      e.stopPropagation();
      onChange?.(null);
      setSearchTerm('');
      setActive(-1);
      containerRef.current?.querySelector('input')?.focus();
      if (onSearchChange) onSearchChange('');
    };

    // Filter options locally if no external search handler is provided
    const visibleOptions =
      onSearchChange || !searchTerm
        ? options
        : options.filter((opt) =>
            searchKey(opt.label).includes(searchKey(searchTerm)),
          );

    const activeId =
      isOpen && visibleOptions[active] ? listId + '-' + active : undefined;
    useEffect(() => {
      if (activeId)
        document
          .getElementById(activeId)
          ?.scrollIntoView?.({ block: 'nearest' });
    }, [activeId]);

    const navigate = (event: React.KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented || event.nativeEvent.isComposing) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        setIsOpen(true);
        const count = visibleOptions.length;
        const next =
          event.key === 'ArrowDown'
            ? active + 1
            : active < 0
              ? count - 1
              : active - 1;
        setActive(count ? (next + count) % count : -1);
      } else if (isOpen && event.key === 'Enter') {
        event.preventDefault();
        if (visibleOptions[active]) handleSelectOption(visibleOptions[active]);
      } else if (isOpen && event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        setIsOpen(false);
      }
    };

    const wrapperClasses = cn(
      'relative flex items-center w-full transition-colors border',
      'rounded-[12px] bg-surface group',
      fieldHeight.standard,
      isOpen || hasError
        ? 'border-brand-600 ring-1 ring-brand-600'
        : 'border-gray-200 hover:border-gray-300',
      hasError && !isOpen && 'border-red-600 ring-red-600',
      disabled && 'bg-gray-80 border-gray-100 cursor-not-allowed',
    );

    return (
      <div
        className={cn('flex flex-col w-full gap-1.5 relative', className)}
        ref={containerRef}
      >
        {label && (
          <label
            htmlFor={id}
            className={cn(
              'text-[14px] font-medium leading-none mb-0.5 select-none',
              disabled ? 'text-gray-400' : 'text-gray-900',
              hasError && 'text-red-700',
            )}
          >
            {label}
            {required && <span className="ml-1 text-red-600">*</span>}
          </label>
        )}

        <div
          className={wrapperClasses}
          onClick={() => {
            if (!disabled) {
              const field = containerRef.current?.querySelector('input');
              field?.focus();
              if (!isOpen) field?.select();
              setIsOpen(true);
            }
          }}
        >
          <div className="flex items-center justify-center shrink-0 pl-3 pr-2 text-gray-500">
            <Search className="w-4 h-4" />
          </div>

          <input
            ref={ref}
            id={id}
            type="text"
            disabled={disabled}
            value={searchTerm ?? selectedOption?.label ?? ''}
            onChange={handleInputChange}
            role="combobox"
            aria-expanded={isOpen}
            aria-autocomplete="list"
            aria-controls={isOpen ? listId : undefined}
            aria-activedescendant={activeId}
            aria-invalid={hasError || undefined}
            aria-required={required || undefined}
            aria-describedby={fieldDescriptionIds(
              description,
              message ? id + '-message' : undefined,
            )}
            onKeyDown={navigate}
            onBlur={(event) => {
              onBlur?.(event);
              setIsOpen(false);
              setActive(-1);
            }}
            onFocus={(event) => {
              onFocus?.(event);
              setIsOpen(true);
              event.currentTarget.select();
            }}
            placeholder={placeholder}
            className={cn(
              'flex-1 min-w-0 w-full bg-transparent border-none outline-none text-[14px] text-gray-900 placeholder:text-gray-400 h-full',
              disabled && 'text-gray-400 cursor-not-allowed',
            )}
            autoComplete="off"
            {...props}
          />

          <div className="flex items-center justify-center shrink-0 pr-2 pl-1 text-gray-500 gap-1">
            {value != null && !disabled && (
              <button
                type="button"
                onClick={handleClear}
                className={clearSelection}
                title="Limpar seleção"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <ChevronDown
              className={cn(
                'w-4 h-4 transition-transform',
                isOpen && 'rotate-180',
              )}
            />
          </div>
        </div>

        {/* Dropdown Options */}
        {isOpen && (
          <div
            ref={listRef}
            role="listbox"
            aria-label={label ?? props['aria-label']}
            id={listId}
            onMouseDown={(event) => event.preventDefault()}
            className={cn(selectorList, 'rounded-[12px]')}
          >
            {visibleOptions.length === 0 ? (
              <div className="px-4 py-3 text-sm text-gray-500 text-center">
                Nenhum resultado encontrado
              </div>
            ) : (
              visibleOptions.map((opt, index) => {
                const isSelected = String(opt.value) === String(value);
                return (
                  <div
                    key={opt.value}
                    id={listId + '-' + index}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => handleSelectOption(opt)}
                    className={cn(
                      selectorOption,
                      isSelected
                        ? 'bg-brand-50 text-brand-700 font-medium'
                        : 'text-gray-900 hover:bg-gray-90',
                      active === index && activeOption,
                    )}
                  >
                    <span className={selectorLabel}>{opt.label}</span>
                    {isSelected && (
                      <Check className="w-4 h-4 text-brand-600 shrink-0 ml-2" />
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {message && (
          <div
            id={id + '-message'}
            role={hasError ? 'alert' : undefined}
            className={cn(
              'flex items-center gap-1.5 text-[12px] font-medium leading-none mt-0.5',
              hasError ? 'text-red-700' : 'text-gray-500',
              disabled && 'text-gray-400',
            )}
          >
            {hasError && <AlertCircle className="w-3.5 h-3.5" />}
            <span>{message}</span>
          </div>
        )}
      </div>
    );
  },
);

EzSearch.displayName = 'EzSearch';
