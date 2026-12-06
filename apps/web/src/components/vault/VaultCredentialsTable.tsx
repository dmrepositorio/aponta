// Tabela de senhas do cofre (issue 664).
import type { VaultCredential } from '../../hooks/useVault';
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
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[14px]">
        <caption className="sr-only">Senhas do cofre</caption>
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
      </table>
    </div>
  );
}
