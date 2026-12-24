// Célula de usuário ou senha: valor mascarado ou revelado, segundos restantes, revelar e copiar
// (issue 664; era o `renderSecret` da página).
import { Eye, EyeOff } from 'lucide-react';
import type { VaultCredential } from '../../hooks/useVault';
import { EzButton } from '../ds';
import { SECRET_FIELDS, type SecretField } from './vaultPageCommon';
import { VaultCopyButton } from './VaultCopyButton';
import type { VaultSecretReveal } from './useVaultSecretReveal';

export type VaultSecretCellState = Pick<
  VaultSecretReveal,
  | 'revealed'
  | 'expiresAt'
  | 'now'
  | 'pending'
  | 'copiedKey'
  | 'handleToggleReveal'
  | 'handleCopy'
>;

export function VaultSecretCell({
  cred,
  field,
  revealed,
  expiresAt,
  now,
  pending,
  copiedKey,
  handleToggleReveal,
  handleCopy,
}: VaultSecretCellState & { cred: VaultCredential; field: SecretField }) {
  if (!(field === 'username' ? cred.hasUsername : cred.hasPassword))
    return <span className="text-gray-600">—</span>;
  const { noun } = SECRET_FIELDS[field];
  const key = `${cred.id}:${field}`;
  const shown = key in revealed;
  return (
    <div className="flex items-center gap-1 text-gray-700">
      <span
        className={
          shown ? 'min-w-0 flex-1 select-all break-all font-mono' : 'flex-1'
        }
      >
        {shown ? revealed[key] : '••••••••'}
      </span>
      {shown && (
        <span className="shrink-0 text-xs tabular-nums text-gray-600">
          {Math.max(0, Math.ceil(((expiresAt[key] ?? now) - now) / 1000))} s
        </span>
      )}
      <EzButton
        variant="tertiary"
        size="small"
        leftIcon={shown ? EyeOff : Eye}
        title={`Revelar ${noun}`}
        aria-label={`Revelar ${noun} de ${cred.name}`}
        aria-pressed={shown}
        disabled={pending.includes(key)}
        aria-busy={pending.includes(key)}
        onClick={() => handleToggleReveal(cred.id, field)}
      />
      <VaultCopyButton
        copied={copiedKey === key}
        title={`Copiar ${noun}`}
        label={`Copiar ${noun} de ${cred.name}`}
        onClick={() => handleCopy(cred.id, field)}
      />
    </div>
  );
}
