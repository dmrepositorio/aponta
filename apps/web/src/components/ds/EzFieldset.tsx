import type { ComponentPropsWithoutRef } from 'react';
import { cn } from './utils';

export interface EzFieldsetProps extends ComponentPropsWithoutRef<'fieldset'> {
  legend: string;
  fieldsClassName?: string;
}

/** O grupo não limita a largura do formulário nem corta os menus dos campos. */
export function EzFieldset({
  legend,
  fieldsClassName,
  className,
  children,
  ...props
}: EzFieldsetProps) {
  return (
    <fieldset {...props} className={cn('min-w-0', className)}>
      <legend className="mb-4 text-base font-semibold text-gray-900 [overflow-wrap:anywhere]">
        {legend}
      </legend>
      <div
        className={cn('grid grid-cols-1 items-start gap-4', fieldsClassName)}
      >
        {children}
      </div>
    </fieldset>
  );
}
