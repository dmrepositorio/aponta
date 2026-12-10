export interface EzSearchSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface EzSearchSelectProps {
  options: EzSearchSelectOption[];
  value: string;
  onChange: (value: string) => void;
  id?: string;
  label?: string;
  'aria-label'?: string;
  placeholder?: string;
  disabled?: boolean;
  variant?: 'default' | 'compact';
  className?: string;
}

/** Stub neutro do RED (#713): a implementação vem no commit seguinte. */
export function EzSearchSelect(_props: EzSearchSelectProps) {
  return <input role="combobox" />;
}
