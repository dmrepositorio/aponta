// Tabela de senhas do cofre (issue 664).
import type { VaultCredential } from '../../hooks/useVault';
import './vaultCredentials.css';
import { EzGridWrapper } from '../ds';
import {
  VaultCredentialRow,
  type VaultCredentialRowActions,
} from './VaultCredentialRow';

export function VaultCredentialsTable({
  credentials,
  canEdit,
  ...rowActions
}: VaultCredentialRowActions & {
  credentials: VaultCredential[];
  canEdit: boolean;
}) {
  return (
    // O cartão em volta já tem borda e cantos: o wrapper entra sem os dele (issue 698).
    <EzGridWrapper
      tableLabel="Senhas do cofre"
      tableClassName="vault-credentials table-fixed sm:min-w-0"
      className="vault-credential-grid rounded-none border-0 text-[14px]"
    >
      <thead className="bg-gray-90/60 text-gray-600">
        <tr>
          <th scope="col" className="px-4 py-2 font-medium">
            Nome
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Usuário
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            Senha
          </th>
          <th scope="col" className="px-4 py-2 font-medium">
            URL
          </th>
          {canEdit && (
            <th scope="col" className="px-4 py-2 font-medium text-right">
              Ações
            </th>
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {credentials.map((cred) => (
          <VaultCredentialRow
            key={cred.id}
            cred={cred}
            canEdit={canEdit}
            {...rowActions}
          />
        ))}
      </tbody>
    </EzGridWrapper>
  );
}
