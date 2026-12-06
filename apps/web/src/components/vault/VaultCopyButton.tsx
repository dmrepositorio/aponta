// Botão de copiar com a confirmação "Copiado" ao lado (issue 664; era o `CopyButton` da página).
import { Copy } from 'lucide-react';
import { EzButton } from '../ds';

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
    <span className="relative inline-flex">
      <EzButton
        variant="tertiary"
        size="small"
        leftIcon={Copy}
        title={title}
        aria-label={label}
        onClick={onClick}
      />
      {copied && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-full left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-[8px] bg-gray-1000/90 px-2 py-1 text-xs font-medium text-white shadow-lg"
        >
          Copiado
        </span>
      )}
    </span>
  );
}
