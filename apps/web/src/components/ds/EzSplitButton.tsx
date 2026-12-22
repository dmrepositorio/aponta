import { ButtonHTMLAttributes, forwardRef } from 'react';
import { cn } from './utils';
import { EzActionsButton, type EzActionsButtonAction } from './EzActionsButton';
import { EzButton } from './EzButton';

export interface EzSplitButtonAction extends EzActionsButtonAction {
  label: string;
  onClick: () => void;
}

export interface EzSplitButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onClick'
> {
  /**
   * Label of the main (primary) action button.
   */
  label: string;
  /**
   * Called when the main button is clicked.
   */
  onClick?: () => void;
  /**
   * Secondary actions displayed in the dropdown opened by the chevron button.
   */
  actions: EzSplitButtonAction[];
  /** Enquanto a operação está pendente, as duas partes ficam indisponíveis. */
  loading?: boolean;
}

/**
 * Aponta DS Split Button (inspired by @sankhyalabs/ezui)
 * A primary action button glued to a chevron button that opens a dropdown
 * of secondary actions.
 */
export const EzSplitButton = forwardRef<HTMLButtonElement, EzSplitButtonProps>(
  (
    { label, onClick, actions, className, disabled, loading, ...props },
    ref,
  ) => (
    <div className={cn('relative inline-flex max-w-full', className)}>
      <EzButton
        {...props}
        ref={ref}
        label={label}
        onClick={onClick}
        disabled={disabled}
        loading={loading}
        className="rounded-r-none focus-visible:z-10"
      />
      <EzActionsButton
        label=""
        aria-label="Mais ações"
        disabled={disabled || loading}
        actions={actions}
        className="w-9 justify-center rounded-l-none rounded-r-[24px] border-brand-600 border-l-white/50 bg-brand-600 px-0 text-white hover:border-brand-700 hover:bg-brand-700 disabled:bg-gray-400 disabled:border-gray-400 disabled:opacity-100"
      />
    </div>
  ),
);

EzSplitButton.displayName = 'EzSplitButton';
