import { FieldLabel, FieldMessage } from './FieldParts';
import { forwardRef, InputHTMLAttributes, useId } from 'react';
import { cn, fieldDescriptionIds, fieldHeight } from './utils';

export interface EzDateTimeInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'size'
> {
  label?: string;
  message?: string;
  hasError?: boolean;
}

export const EzDateTimeInput = forwardRef<
  HTMLInputElement,
  EzDateTimeInputProps
>(
  (
    {
      label,
      hasError = false,
      className,
      disabled,
      id: idProp,
      message,
      required,
      'aria-describedby': describedByProp,
      ...props
    },
    ref,
  ) => {
    const generatedId = useId();
    const id = idProp ?? generatedId;
    const messageId = `${id}-message`;

    return (
      <div className="flex flex-col min-w-0 w-full gap-1">
        <FieldLabel
          id={id}
          label={label}
          disabled={disabled}
          hasError={hasError}
          required={required}
          classic
        />
        <input
          ref={ref}
          id={id}
          type="datetime-local"
          disabled={disabled}
          required={required}
          aria-required={required || undefined}
          aria-invalid={hasError || undefined}
          aria-describedby={fieldDescriptionIds(
            describedByProp,
            message ? messageId : undefined,
          )}
          className={cn(
            fieldHeight.classic,
            'min-w-0 w-full rounded-none border bg-surface px-2 text-[13px] text-gray-900 outline-none transition-colors',
            'focus:border-brand-600 focus:ring-1 focus:ring-brand-600',
            hasError
              ? 'border-red-600'
              : 'border-gray-300 hover:border-gray-400',
            disabled && 'cursor-not-allowed bg-gray-80 text-gray-400',
            className,
          )}
          {...props}
        />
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

EzDateTimeInput.displayName = 'EzDateTimeInput';
