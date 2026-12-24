import { useRef, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { VaultCredentialsTable } from './VaultCredentialsTable';
import { VaultCredentialsToolbar } from './VaultCredentialsToolbar';
import { VaultFeedbackArea } from './VaultFeedbackArea';
import { useVaultSecretReveal } from './useVaultSecretReveal';
import type { useRevealCredential } from '../../hooks/useVault';

const examples = [
  'Central de atendimento',
  'PortalDeDemonstraçãoComNomeMuitoLongoSemEspaçosParaValidarALeitura',
  'VPN',
].map((name, index) => ({
  name,
  id: String(index),
  organizationId: 'demo',
  createdAt: '',
  updatedAt: '',
  hasUsername: index !== 2,
  hasPassword: true,
  url: index === 2 ? null : 'https://example.org/central/atendimento/portal',
}));
type Request = Parameters<
  ReturnType<typeof useRevealCredential>['mutateAsync']
>[0];

export function VaultExample({ canEdit = true }: { canEdit?: boolean }) {
  const [search, setSearch] = useState('');
  const rows = examples.filter((item) =>
    item.name.toLowerCase().includes(search.toLowerCase()),
  );
  const revealMutation = {
    reset: () => undefined,
    mutateAsync: async ({ field }: Request) =>
      field === 'username'
        ? 'atendimento.exemplo@example.org'
        : 'valor-ficticio-para-demonstrar-quebra-de-linha-'.repeat(2),
  };
  const state = useVaultSecretReveal({
    searchTimer: useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    revealMutation,
    // A demonstração confirma a interação sem alterar a área de transferência.
    writeClipboard: async () => undefined,
  });
  const simulationNotice = 'Ação simulada. Nenhuma alteração foi feita.';
  const simulate = () =>
    state.showFeedback({
      kind: 'success',
      text: simulationNotice,
    });
  return (
    <section
      aria-label="Demonstração do cofre"
      className="rounded-xl border border-gray-200 bg-white overflow-hidden"
    >
      <VaultCredentialsToolbar
        searchInput={search}
        handleSearch={(value) => {
          state.hideAllFields();
          setSearch(value);
        }}
        canEdit={canEdit}
        selectedFolder={undefined}
        openFolderModal={simulate}
        askDelete={simulate}
        meta={{ total: rows.length, limit: 10, page: 1, totalPages: 1 }}
        credentialsQuery={{ isPlaceholderData: false }}
        openCredentialModal={simulate}
      />
      {state.feedback?.kind === 'success' &&
        state.feedback.text === simulationNotice && (
          <p aria-hidden="true" className="px-4 py-2 text-sm text-gray-700">
            {state.feedback.text}
          </p>
        )}
      <VaultFeedbackArea
        announcement={state.announcement}
        feedback={state.feedback}
        showFeedback={state.showFeedback}
      />
      {rows.length ? (
        <VaultCredentialsTable
          credentials={rows}
          canEdit={canEdit}
          revealed={state.revealed}
          expiresAt={state.expiresAt}
          now={state.now}
          pending={state.pending}
          copiedKey={state.copiedKey}
          handleToggleReveal={state.handleToggleReveal}
          handleCopy={state.handleCopy}
          handleCopyUrl={state.handleCopyUrl}
          openCredentialModal={simulate}
          askDelete={simulate}
        />
      ) : (
        <p className="p-4">Nenhuma senha encontrada</p>
      )}
    </section>
  );
}
export default {
  title: 'Cofre/Credenciais',
  component: VaultExample,
  excludeStories: ['VaultExample'],
} satisfies Meta<typeof VaultExample>;
export const Gestao: StoryObj<typeof VaultExample> = {};
export const Leitura: StoryObj<typeof VaultExample> = {
  args: { canEdit: false },
};
