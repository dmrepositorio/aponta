import { FieldLabel, FieldMessage } from './FieldParts';
import {
  InputHTMLAttributes,
  forwardRef,
  useCallback,
  useRef,
  useId,
} from 'react';
import { fieldHeight, cn, fieldDescriptionIds } from './utils';
import { Calendar, Clock } from 'lucide-react';

export interface NativePickerProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'size'
> {
  label?: string;
  message?: string;
  hasError?: boolean;
}

// Data e hora compartilham o acionamento, inclusive a digitação quando o navegador recusa o seletor.
export const NativePicker = forwardRef<
  HTMLInputElement,
  NativePickerProps & { kind: 'date' | 'time' }
>(
  (
    {
      kind,
      label,
      message,
      hasError = false,
      className,
      disabled,
      id: idProp,
      required,
      'aria-describedby': describedByProp,
      ...props
    },
    ref,
  ) => {
    const Icon = kind === 'date' ? Calendar : Clock;
    const generatedId = useId();
    const id = idProp ?? generatedId;
    const messageId = `${id}-message`;
    const describedBy = fieldDescriptionIds(
      describedByProp,
      message ? messageId : undefined,
    );
    // Referência interna para abrir o seletor; o ref do consumidor (objeto ou função) recebe o mesmo nó.
    const inputRef = useRef<HTMLInputElement | null>(null);
    const setRefs = useCallback(
      (node: HTMLInputElement | null) => {
        inputRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const wrapperClasses = cn(
      'relative flex items-center w-full overflow-hidden transition-colors border',
      'rounded-[12px] bg-surface group',
      fieldHeight.standard,
      'ez-focus-within',
      hasError
        ? 'border-red-600 [--color-focus:var(--color-red-600)]'
        : 'border-gray-200 hover:border-gray-300 focus-within:border-brand-600',
      disabled && 'bg-gray-80 border-gray-100 cursor-not-allowed',
    );

    return (
      <div className={cn('flex flex-col w-full gap-1.5', className)}>
        <FieldLabel
          id={id}
          label={label}
          disabled={disabled}
          hasError={hasError}
          required={required}
        />

        <div
          className={wrapperClasses}
          onClick={() => {
            const input = inputRef.current;
            if (!input || disabled || input.readOnly) return;
            if (!input.showPicker) {
              input.focus();
              return;
            }
            try {
              input.showPicker();
            } catch {
              // Em iframe de outra origem o navegador pode recusar showPicker.
              input.focus();
            }
          }}
        >
          <button
            type="button"
            disabled={disabled || props.readOnly}
            aria-label={kind === 'date' ? 'Abrir calendário' : 'Abrir relógio'}
            className="relative z-10 inline-flex size-9 shrink-0 items-center justify-center rounded text-gray-500 cursor-pointer disabled:cursor-not-allowed ez-focus-inset ez-touch-target"
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
          </button>

          <input
            ref={setRefs}
            id={id}
            type={kind}
            disabled={disabled}
            required={required}
            aria-required={required || undefined}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              'flex-1 min-w-0 w-full bg-transparent border-none outline-none text-[14px] text-gray-900 placeholder:text-gray-400 h-full',
              'pr-3',
              // Hide the native icon in webkit based browsers to use our custom one
              '[&::-webkit-calendar-picker-indicator]:opacity-0 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer',
              disabled &&
                'text-gray-400 placeholder:text-gray-300 cursor-not-allowed',
            )}
            {...props}
          />
        </div>

        <FieldMessage
          id={messageId}
          message={message}
          disabled={disabled}
          hasError={hasError}
        />
      </div>
    );
  },
);

NativePicker.displayName = 'NativePicker';
