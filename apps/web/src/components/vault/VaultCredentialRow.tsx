// Linha da tabela de senhas: nome, usuário, senha, URL e as ações de editar e excluir (issue 664).
import { ExternalLink, Pencil, Trash2 } from 'lucide-react';
import type { VaultCredential } from '../../hooks/useVault';
import { EzButton } from '../ds';
import { DANGER_ICON, type DeleteTarget } from './vaultPageCommon';
import { VaultCopyButton } from './VaultCopyButton';
import { VaultSecretCell, type VaultSecretCellState } from './VaultSecretCell';
import type { VaultSecretReveal } from './useVaultSecretReveal';

export type VaultCredentialRowActions = VaultSecretCellState &
  Pick<VaultSecretReveal, 'handleCopyUrl'> & {
    openCredentialModal: (next: { credential?: VaultCredential }) => void;
    askDelete: (target: DeleteTarget) => void;
  };

export function VaultCredentialRow({
  cred,
  canEdit,
  copiedKey,
  handleCopyUrl,
  openCredentialModal,
  askDelete,
  ...secretActions
}: VaultCredentialRowActions & { cred: VaultCredential; canEdit: boolean }) {
  const secretCell = { ...secretActions, copiedKey };
  return (
    <tr className="hover:bg-gray-90/40">
      <td className="px-4 py-1.5">
        <span className="font-medium text-gray-900">{cred.name}</span>
      </td>
      <td className="px-4 py-1.5">
        <span className="vault-column-label" aria-hidden="true">
          Usuário
        </span>
        <VaultSecretCell cred={cred} field="username" {...secretCell} />
      </td>
      <td className="px-4 py-1.5">
        <span className="vault-column-label" aria-hidden="true">
          Senha
        </span>
        <VaultSecretCell cred={cred} field="password" {...secretCell} />
      </td>
      <td className="px-4 py-1.5">
        <span className="vault-column-label" aria-hidden="true">
          URL
        </span>
        {cred.url ? (
          <div className="flex items-center gap-1 text-gray-700">
            <span className="min-w-0 flex-1" title={cred.url}>
              {cred.url}
            </span>
            <VaultCopyButton
              copied={copiedKey === `${cred.id}:url`}
              title="Copiar URL"
              label={`Copiar URL de ${cred.name}`}
              onClick={() => handleCopyUrl(cred.id, cred.url ?? '')}
            />
            <a
              href={cred.url}
              target="_blank"
              rel="noreferrer"
              title="Abrir URL"
              aria-label={`Abrir URL de ${cred.name}`}
              className="inline-flex shrink-0 h-[32px] w-[32px] items-center justify-center rounded-full text-brand-600 hover:text-brand-800 ez-focus"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : (
          <span className="text-gray-600">—</span>
        )}
      </td>
      {canEdit && (
        <td className="px-4 py-1.5 text-right">
          <div className="flex justify-end gap-1">
            <EzButton
              variant="tertiary"
              size="small"
              leftIcon={Pencil}
              title="Editar"
              aria-label={`Editar ${cred.name}`}
              onClick={() => openCredentialModal({ credential: cred })}
            />
            <EzButton
              variant="tertiary"
              size="small"
              leftIcon={Trash2}
              title="Excluir"
              aria-label={`Excluir ${cred.name}`}
              className={DANGER_ICON}
              onClick={() =>
                askDelete({
                  kind: 'credential',
                  credential: cred,
                })
              }
            />
          </div>
        </td>
      )}
    </tr>
  );
}
