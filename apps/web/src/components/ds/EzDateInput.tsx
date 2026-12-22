import { forwardRef } from 'react';
import { NativePicker, type NativePickerProps } from './NativePicker';

export type EzDateInputProps = NativePickerProps;

/** O rótulo usa o ID do consumidor ou um ID gerado por instância. */
export const EzDateInput = forwardRef<HTMLInputElement, EzDateInputProps>(
  (props, ref) => <NativePicker {...props} kind="date" ref={ref} />,
);

EzDateInput.displayName = 'EzDateInput';
