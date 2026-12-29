import { cn } from './utils';

export interface EzSegmentedOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface EzSegmentedProps<T extends string> {
  options: EzSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Nome acessível do grupo (ex.: "Visualização"). */
  'aria-label': string;
  className?: string;
  /** `default` (42 px) ou `toolbar` (36 px a partir de `sm`, 44 px abaixo). */
  size?: 'default' | 'toolbar';
}

/**
 * Aponta DS Segmented control: alterna entre visões do mesmo conteúdo (ex.: Lista/Kanban).
 * Botões com `aria-pressed` dentro de um grupo nomeado. Não usa semântica de aba
 * (`tab`/`aria-selected`) porque não há painéis; por isso não reaproveita o `EzTabs`.
 */
export function EzSegmented<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'default',
  'aria-label': ariaLabel,
}: EzSegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex shrink-0 items-center rounded-control border border-gray-200 bg-gray-90 p-1 text-[13px]',
        size === 'toolbar'
          ? 'max-sm:h-11 sm:h-[var(--control-height-toolbar)]'
          : 'h-[var(--control-height-md)]',
        className,
      )}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-full cursor-pointer rounded-[6px] border px-3 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-500',
              selected
                ? 'border-gray-200 bg-surface text-brand-600 shadow-sm'
                : 'border-transparent text-gray-500 hover:text-gray-900',
              option.disabled &&
                'cursor-not-allowed opacity-50 hover:text-gray-500',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export default EzSegmented;
