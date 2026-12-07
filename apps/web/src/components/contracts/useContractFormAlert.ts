import { useEffect, useRef, useState } from 'react';

/** Mensagem de validação do formulário de contrato e o foco no alerta a cada falha. */
export function useContractFormAlert(error?: string) {
  const [validation, setValidation] = useState('');
  // Cada tentativa que falha conta, mesmo com a mesma mensagem: o alerta fica no topo e o Salvar no fim
  // (a 390 px a 1.500 px dele), então a falha leva o foco e a vista ao alerta.
  const [failed, setFailed] = useState(0);
  const alertRef = useRef<HTMLDivElement>(null);
  const fail = (message: string) => {
    setValidation(message);
    setFailed((count) => count + 1);
  };
  useEffect(() => {
    if (!failed && !error) return;
    alertRef.current?.scrollIntoView?.({ block: 'center' }); // jsdom não implementa, como no EzSelect
    alertRef.current?.focus({ preventScroll: true });
  }, [failed, error]);
  return { validation, setValidation, alertRef, fail };
}
