import { FieldLabel, FieldMessage } from './FieldParts';
import { TextareaHTMLAttributes, forwardRef, useId } from 'react';
import { cn, fieldDescriptionIds } from './utils';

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
      'rounded-[12px] bg-surface group',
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

EzTextArea.displayName = 'EzTextArea';
