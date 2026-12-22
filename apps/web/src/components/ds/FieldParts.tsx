import { AlertCircle } from 'lucide-react';
import { cn } from './utils';

interface FieldState {
  id: string;
  disabled?: boolean;
  hasError?: boolean;
}

export function FieldLabel({
  id,
  label,
  disabled,
  hasError,
  required,
  classic,
}: FieldState & {
  label?: string;
  required?: boolean;
  classic?: boolean;
}) {
  if (!label) return null;
  return (
    <label
      htmlFor={id}
      className={cn(
        classic ? 'text-[13px]' : 'text-[14px]',
        'font-medium leading-none mb-0.5 select-none [overflow-wrap:anywhere]',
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
  );
}

export function FieldMessage({
  id,
  message,
  disabled,
  hasError,
}: FieldState & { message?: string }) {
  if (!message) return null;
  return (
    <div
      id={id}
      role={hasError ? 'alert' : undefined}
      className={cn(
        'flex items-center gap-1.5 text-[12px] font-medium leading-snug mt-0.5 [overflow-wrap:anywhere]',
        hasError ? 'text-red-700' : 'text-gray-700',
        disabled && 'text-gray-400',
      )}
    >
      {hasError && (
        <AlertCircle aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}
