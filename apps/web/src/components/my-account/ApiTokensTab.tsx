import { useState } from 'react';
import { useApiTokens } from '../../hooks/useApiTokens';
import { EzAlert, EzButton, EzDialog, EzTextInput } from '../ds';

const pad2 = (value: number) => String(value).padStart(2, '0');
/** dd/MM/aaaa HH:mm no fuso do navegador, sem segundos. */
function formatShortDateTime(date: Date) {
  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function ApiTokensTab() {
  const { listQuery, createMutation, revokeMutation } = useApiTokens();
  const [name, setName] = useState('');
  const [justCreatedToken, setJustCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const submitNewToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setCreateError(null);
    try {
      const created = await createMutation.mutateAsync(name.trim());
      setJustCreatedToken(created.token);
      setCopied(false);
      setCopyError(false);
      setConfirmClose(false);
      setName('');
    } catch {
      setCreateError('Não foi possível gerar o token. Tente novamente.');
    }
  };

  const copyTokenToClipboard = async () => {
    if (!justCreatedToken) return;
    try {
      await navigator.clipboard.writeText(justCreatedToken);
      setCopied(true);
      setCopyError(false);
      setConfirmClose(false);
    } catch {
      // Fora de HTTPS ou sem permissão o clipboard recusa: não marcar "Copiado!".
      setCopied(false);
      setCopyError(true);
    }
  };

  const dismissCreatedToken = () => {
    if (!copied && !confirmClose) {
      setConfirmClose(true);
      return;
    }
    setJustCreatedToken(null);
    setConfirmClose(false);
    setCopyError(false);
  };

  const confirmRevoke = () => {
    if (!revokeTarget) return;
    revokeMutation.mutate(revokeTarget.id, {
      onSettled: () => setRevokeTarget(null),
    });
  };

  const formatDate = (iso: string) => formatShortDateTime(new Date(iso));
  const formatLastUsed = (iso: string | null) =>
    iso ? formatDate(iso) : 'Nunca usado';

  return (
    <div className="space-y-6 rounded-lg border border-gray-200 bg-surface p-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Tokens de API</h2>
        <p className="mt-1 text-sm text-gray-500">
          Gere um token pessoal para integrações externas (ex: servidor MCP para
          IAs). O token herda exatamente o mesmo nível de acesso da sua conta.
        </p>
      </div>

      {justCreatedToken && (
        <CreatedTokenNotice
          token={justCreatedToken}
          copied={copied}
          copyError={copyError}
          confirmClose={confirmClose}
          onCopy={copyTokenToClipboard}
          onDismiss={dismissCreatedToken}
        />
      )}

      {createError && (
        <EzAlert variant="error" role="alert">
          {createError}
        </EzAlert>
      )}

      <form onSubmit={submitNewToken} className="flex items-end gap-2">
        <div className="flex-1">
          <EzTextInput
            id="token-name"
            label="Nome do token"
            placeholder="Ex: Claude Desktop"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
          />
        </div>
        <EzButton
          type="submit"
          disabled={createMutation.isPending || !name.trim()}
          className="whitespace-nowrap"
        >
          Gerar token
        </EzButton>
      </form>

      <div className="space-y-2">
        {listQuery.isLoading && (
          <p className="text-sm text-gray-500">Carregando...</p>
        )}
        {!listQuery.isLoading && listQuery.data?.length === 0 && (
          <p className="text-sm text-gray-500">Nenhum token criado ainda.</p>
        )}
        {listQuery.data?.map((token) => (
          <div
            key={token.id}
            className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2"
          >
            <div>
              <p className="text-sm font-medium text-gray-900">{token.name}</p>
              <p className="text-xs text-gray-500">
                Criado em {formatDate(token.createdAt)} · Último uso:{' '}
                {formatLastUsed(token.lastUsedAt)}
              </p>
            </div>
            <EzButton
              type="button"
              variant="danger"
              size="small"
              onClick={() =>
                setRevokeTarget({ id: token.id, name: token.name })
              }
            >
              Revogar
            </EzButton>
          </div>
        ))}
      </div>

      <EzDialog
        open={revokeTarget !== null}
        variant="danger"
        title="Revogar token?"
        message={`O token "${revokeTarget?.name ?? ''}" será revogado e qualquer integração usando-o perderá acesso imediatamente. Essa ação não pode ser desfeita.`}
        confirmLabel="Revogar token"
        confirmLoading={revokeMutation.isPending}
        onConfirm={confirmRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}

interface CreatedTokenNoticeProps {
  token: string;
  copied: boolean;
  copyError: boolean;
  confirmClose: boolean;
  onCopy: () => void;
  onDismiss: () => void;
}

// O token só é exibido uma vez ("ele não será exibido novamente"); por isso fechar sem copiar pede confirmação.
function CreatedTokenNotice({
  token,
  copied,
  copyError,
  confirmClose,
  onCopy,
  onDismiss,
}: CreatedTokenNoticeProps) {
  return (
    <div className="space-y-2 rounded-lg border-2 border-amber-400 bg-amber-50 p-4">
      <p className="text-sm font-semibold text-amber-800">
        Copie seu token agora — ele não será exibido novamente!
      </p>
      <div className="flex items-center gap-2">
        <code className="flex-1 overflow-x-auto rounded border border-gray-200 bg-surface px-2 py-1 text-xs">
          {token}
        </code>
        <EzButton type="button" size="small" onClick={onCopy}>
          {copied ? 'Copiado!' : 'Copiar'}
        </EzButton>
      </div>
      {copyError && (
        <EzAlert variant="error" role="alert">
          Não foi possível copiar automaticamente. Selecione o token acima e
          copie manualmente.
        </EzAlert>
      )}
      {confirmClose && (
        <p className="text-xs font-medium text-amber-800">
          Você ainda não copiou o token e ele não será exibido de novo.
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs text-amber-700 hover:underline"
        >
          Entendi, fechar
        </button>
        {confirmClose && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs font-semibold text-red-700 hover:underline"
          >
            Fechar sem copiar
          </button>
        )}
      </div>
    </div>
  );
}
