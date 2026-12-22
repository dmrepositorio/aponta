import { forwardRef } from 'react';
import { NativePicker, type NativePickerProps } from './NativePicker';

export type EzTimeInputProps = NativePickerProps;

/** O rótulo usa o ID do consumidor ou um ID gerado por instância. */
export const EzTimeInput = forwardRef<HTMLInputElement, EzTimeInputProps>(
  (props, ref) => <NativePicker {...props} kind="time" ref={ref} />,
);

EzTimeInput.displayName = 'EzTimeInput';
