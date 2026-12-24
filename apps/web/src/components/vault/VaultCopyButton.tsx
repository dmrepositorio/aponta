// Botão de copiar com a confirmação "Copiado" ao lado (issue 664; era o `CopyButton` da página).
import { Check, Copy } from 'lucide-react';
import { EzButton, EzTooltip } from '../ds';

export function VaultCopyButton({
  copied,
  title,
  label,
  onClick,
}: {
  copied: boolean;
  title: string;
  label: string;
  onClick: () => void;
}) {
  return (
    <EzTooltip open={copied} content="Copiado">
      <EzButton
        variant="tertiary"
        size="small"
        leftIcon={copied ? Check : Copy}
        className={copied ? 'bg-green-100 text-green-800' : undefined}
        title={copied ? undefined : title}
        aria-label={label}
        onClick={onClick}
      />
    </EzTooltip>
  );
}
