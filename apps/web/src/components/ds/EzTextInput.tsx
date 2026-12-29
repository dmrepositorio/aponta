import { FieldLabel, FieldMessage } from './FieldParts';
import {
  forwardRef,
  InputHTMLAttributes,
  ReactNode,
  useState,
  useId,
} from 'react';
import { fieldHeight, cn, fieldDescriptionIds } from './utils';
import { Eye, EyeOff } from 'lucide-react';

export interface EzTextInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size'
> {
  /**
   * The text label displayed above the input.
   */
  label?: string;
  /**
   * Optional helper or error message displayed below the input.
   */
  message?: string;
  /**
   * Indicates an error state (changes border and message color to red).
   */
  hasError?: boolean;
  /**
   * The size of the input.
   * @default 'medium'
   */
  size?: 'slim' | 'medium';
  /**
   * Optional icon to display on the left side inside the input.
   */
  leftIcon?: ReactNode;
  /**
   * Optional icon to display on the right side inside the input (e.g., search or clear icon).
   * Note: if `type="password"`, a toggle visibility icon is shown by default.
   */
  rightIcon?: ReactNode;
}

/**
 * Aponta DS Text Input (inspired by @sankhyalabs/ezui)
 * React native implementation with Tailwind CSS.
 *
 * Acessibilidade: sem a prop `id` o campo gera um (useId) e o rótulo se associa a ele; o
 * asterisco de obrigatório fica `aria-hidden` e o controle recebe `aria-required`.
 */
export const EzTextInput = forwardRef<HTMLInputElement, EzTextInputProps>(
  (
    {
      label,
      message,
      hasError = false,
      size = 'medium',
      leftIcon,
      rightIcon,
      className,
      disabled,
      type = 'text',
      required,
      id: idProp,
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
    const isPassword = type === 'password';
    const [passwordVisible, setPasswordVisible] = useState(false);

    const actualType = isPassword && passwordVisible ? 'text' : type;
    const isSlim = size === 'slim';

    // The container classes mimicking Sankhya's --text-input states
    const wrapperClasses = cn(
      'relative flex items-center w-full overflow-hidden transition-colors border',
      'rounded-[12px] bg-surface group',
      // Focus within handles the active border outline
      'ez-focus-within',
      // Base vs Error border
      hasError
        ? 'border-red-600 [--color-focus:var(--color-red-600)]'
        : 'border-gray-200 hover:border-gray-300 focus-within:border-brand-600',
      // Disabled state
      disabled && 'bg-gray-80 border-gray-100 cursor-not-allowed',
      // Sizing
      isSlim ? fieldHeight.classic : fieldHeight.standard,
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
          {leftIcon && (
            <div
              className={cn(
                'flex items-center justify-center shrink-0 pl-3 pr-2 text-gray-500',
                disabled && 'text-gray-300',
              )}
            >
              <span className="w-5 h-5 flex items-center justify-center">
                {leftIcon}
              </span>
            </div>
          )}

          <input
            ref={ref}
            id={id}
            type={actualType}
            disabled={disabled}
            required={required}
            aria-required={required || undefined}
            aria-invalid={hasError || undefined}
            aria-describedby={describedBy}
            className={cn(
              'flex-1 w-full bg-transparent border-none outline-none text-[14px] text-gray-900 placeholder:text-gray-500 h-full',
              // Padding adjustments based on icons presence
              !leftIcon && 'pl-4',
              !(rightIcon || isPassword) && 'pr-4',
              disabled &&
                'text-gray-400 placeholder:text-gray-300 cursor-not-allowed',
            )}
            {...props}
          />

          {(rightIcon || isPassword) && (
            <div
              className={cn(
                'flex items-center justify-center shrink-0 pr-3 pl-2 text-gray-500',
                disabled && 'text-gray-300',
              )}
            >
              {isPassword ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setPasswordVisible(!passwordVisible)}
                  className="inline-flex items-center justify-center min-h-8 min-w-8 -mr-1.5 rounded hover:text-gray-700 transition-colors ez-focus-inset ez-touch-target"
                  aria-label={
                    passwordVisible ? 'Ocultar senha' : 'Mostrar senha'
                  }
                >
                  {passwordVisible ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <span className="w-5 h-5 flex items-center justify-center">
                  {rightIcon}
                </span>
              )}
            </div>
          )}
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

EzTextInput.displayName = 'EzTextInput';
