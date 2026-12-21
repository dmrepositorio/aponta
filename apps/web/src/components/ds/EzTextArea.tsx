import { TextareaHTMLAttributes, forwardRef, useId } from 'react';
import { cn, fieldDescriptionIds } from './utils';
import { AlertCircle } from 'lucide-react';

export interface EzTextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  message?: string;
  hasError?: boolean;
}

/**
 * Aponta DS Text Area
 *
 * Acessibilidade: sem a prop `id` o campo gera um (useId) e o rótulo se associa a ele; o
 * asterisco de obrigatório fica `aria-hidden` e o controle recebe `aria-required`.
 */
export const EzTextArea = forwardRef<HTMLTextAreaElement, EzTextAreaProps>(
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
      'rounded-[12px] bg-white group',
      'ez-focus-within',
      hasError
        ? 'border-red-600 [--color-focus:var(--color-red-600)]'
        : 'border-gray-200 hover:border-gray-300 focus-within:border-brand-600',
      disabled && 'bg-gray-80 border-gray-100 cursor-not-allowed',
    );

    return (
      <div className={cn('flex flex-col w-full gap-1.5', className)}>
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
            aria-required={required || undefined}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              'flex-1 w-full bg-transparent border-none outline-none text-[14px] text-gray-900 placeholder:text-gray-400',
              'min-h-[80px] p-3 resize-y',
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
              'flex items-center gap-1.5 text-[12px] font-medium leading-snug mt-0.5',
              hasError ? 'text-red-700' : 'text-gray-700',
              disabled && 'text-gray-400',
            )}
          >
            {hasError && (
              <AlertCircle
                aria-hidden="true"
                className="w-3.5 h-3.5 shrink-0"
              />
            )}
            <span>{message}</span>
          </div>
        )}
      </div>
    );
  },
);

EzTextArea.displayName = 'EzTextArea';
