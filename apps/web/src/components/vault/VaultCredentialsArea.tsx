// Área da lista: erro com tentar de novo, carregando, vazio (com e sem busca) ou a tabela, que
// chega como `children` (issue 664).
import type { ReactNode } from 'react';
import type { VaultCredential } from '../../hooks/useVault';
import { EzAlert, EzButton, EzEmptyCard, EzSpinner } from '../ds';
import {
  loadErrorMessage,
  type VaultCredentialsQuery,
} from './vaultPageCommon';

export function VaultCredentialsArea({
  credentialsQuery,
  retryButton,
  credentials,
  search,
  handleSearch,
  children,
}: {
  credentialsQuery: VaultCredentialsQuery;
  retryButton: (refetch: () => unknown) => ReactNode;
  credentials: VaultCredential[];
  search: string;
  handleSearch: (value: string) => void;
  children: ReactNode;
}) {
  return credentialsQuery.isError ? (
    <div className="p-4">
      <EzAlert variant="error" action={retryButton(credentialsQuery.refetch)}>
        {loadErrorMessage(credentialsQuery.error, 'senhas')}
      </EzAlert>
    </div>
  ) : credentialsQuery.isLoading ? (
    <div className="flex justify-center p-8">
      <EzSpinner label="Carregando cofre..." />
    </div>
  ) : !credentials.length ? (
    search ? (
      <EzEmptyCard
        title={`Nenhuma senha encontrada para "${search}"`}
        action={
          <EzButton
            variant="secondary"
            label="Limpar busca"
            onClick={() => handleSearch('')}
          />
        }
      />
    ) : (
      <EzEmptyCard title="Esta pasta ainda não tem senhas" />
    )
  ) : (
    children
  );
}
