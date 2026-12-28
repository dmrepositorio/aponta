import { useState } from 'react';
import { parseTypedTime } from '../../lib/typedTime';
import { EzTextInput, type EzTextInputProps } from './EzTextInput';

export interface EzTypedTimeInputProps extends Omit<
  EzTextInputProps,
  'value' | 'onChange' | 'type' | 'hasError' | 'message'
> {
  /** HH:MM, ou vazio enquanto o que foi digitado não é um horário válido. */
  value: string;
  onTimeChange: (time: string) => void;
}

/**
 * Horário por digitação, sem abrir o relógio do navegador (#729). O EzTimeInput continua sendo o
 * campo com seletor.
 */
export function EzTypedTimeInput({
  value,
  onTimeChange,
  onBlur,
  onFocus,
  ...props
}: EzTypedTimeInputProps) {
  // Texto que ainda não é horário. Um `value` preenchido vence, para os atalhos de duração do
  // formulário substituírem o que ficou pela metade.
  const [incompleteText, setIncompleteText] = useState('');
  const [left, setLeft] = useState(false);
  const text = value || incompleteText;
  const isInvalid =
    !value &&
    incompleteText !== '' &&
    (left || incompleteText.replace(/\D/g, '').length >= 4);

  return (
    <EzTextInput
      {...props}
      inputMode="numeric"
      autoComplete="off"
      placeholder="HH:MM"
      maxLength={5}
      value={text}
      hasError={isInvalid}
      message={isInvalid ? 'Horário inválido' : undefined}
      onChange={(event) => {
        const typed = event.target.value;
        const time = parseTypedTime(typed);
        setLeft(false);
        setIncompleteText(time ? '' : typed);
        onTimeChange(time ?? '');
      }}
      onFocus={(event) => {
        // Digitar substitui o horário inteiro, sem apagar antes.
        event.target.select();
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setLeft(true);
        onBlur?.(event);
      }}
    />
  );
}
