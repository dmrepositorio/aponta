import { TextareaHTMLAttributes, forwardRef, useId } from 'react';
import { cn, fieldDescriptionIds } from './utils';
import { AlertCircle } from 'lucide-react';

export interface EzClassicTextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  message?: string;
  hasError?: boolean;
}

/**
 * Aponta DS Classic Text Area (inspired by @sankhyalabs/ezui)
 * Dense, square-cornered textarea matching the "classic" Sankhya visual.
 */
export const EzClassicTextArea = forwardRef<
  HTMLTextAreaElement,
  EzClassicTextAreaProps
>(
  (
    {
      label,
      message,
      hasError,
      className,
      disabled,
      id: idProp,
      required,
      'aria-describedby': describedByProp,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const id = idProp ?? generatedId;
    const messageId = `${id}-message`;
    const describedBy = fieldDescriptionIds(
      describedByProp,
      message ? messageId : undefined,
    );
    const wrapperClasses = cn(
      'relative flex w-full overflow-hidden transition-colors border',
      'rounded-none bg-surface group',
      'ez-focus-within',
      hasError
        ? 'border-red-600 [--color-focus:var(--color-red-600)]'
        : 'border-gray-300 hover:border-gray-400 focus-within:border-brand-600',
      disabled && 'bg-gray-80 border-gray-200 cursor-not-allowed',
    );

    return (
      <div className={cn('flex flex-col w-full gap-1', className)}>
        {label && (
          <label
            htmlFor={id}
            className={cn(
              'text-[13px] font-medium leading-none mb-0.5 select-none',
              disabled ? 'text-gray-400' : 'text-gray-900',
              hasError && 'text-red-700',
            )}
          >
            {label}
            {required && (
              <span aria-hidden="true" className="ml-1 text-red-600">
                *
              </span>
            )}
          </label>
        )}

        <div className={wrapperClasses}>
          <textarea
            ref={ref}
            id={id}
            disabled={disabled}
            required={required}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              'flex-1 w-full bg-transparent border-none outline-none text-[13px] text-gray-900 placeholder:text-gray-400',
              'min-h-[68px] p-2 resize-y',
              disabled &&
                'text-gray-400 placeholder:text-gray-300 cursor-not-allowed',
            )}
            {...props}
          />
        </div>

        {message && (
          <div
            id={messageId}
            role={hasError ? 'alert' : undefined}
            className={cn(
              'flex items-center gap-1.5 text-[11px] font-medium leading-snug mt-0.5',
              hasError ? 'text-red-700' : 'text-gray-700',
              disabled && 'text-gray-400',
            )}
          >
            {hasError && (
              <AlertCircle aria-hidden="true" className="w-3 h-3 shrink-0" />
            )}
            <span>{message}</span>
          </div>
        )}
      </div>
    );
  },
);

EzClassicTextArea.displayName = 'EzClassicTextArea';
