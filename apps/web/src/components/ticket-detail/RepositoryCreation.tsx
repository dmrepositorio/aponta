import { RepositoryPreviewDialog } from './RepositoryPreviewDialog';
import {
  useRepositoryPreview,
  requestOptions,
  type RepositoryPreview,
} from './useRepositoryPreview';
import { useRef, useState } from 'react';
import { isAxiosError } from 'axios';
import { GitBranch, RefreshCw } from 'lucide-react';
import { api } from '../../lib/api';
import { EzButton } from '../ds';
import type { SavedDestination } from './TechnicalDestination';

export interface CreationOption {
  creation?:
    | 'available'
    | 'restricted'
    | 'pending'
    | 'incomplete'
    | 'model-required'
    | 'occupied';
  confirmationId?: string;
}
interface Props extends CreationOption {
  path: string;
  owner: string;
  suggested: string;
  reload: () => void;
  refresh: () => void;
  onLinked: (destination: SavedDestination) => void;
}
type Attempt = Pick<RepositoryPreview, 'name' | 'confirmationId'>;

const creationHint = {
  incomplete:
    'O GitHub App não tem acesso completo aos repositórios. Peça ao administrador para conferir a instalação.',
  'model-required':
    'Peça ao administrador para configurar um modelo ativo e acessível para este tipo de entrega.',
  occupied:
    'Já existe um repositório arquivado com esse nome. Confira o destino com o administrador.',
  restricted:
    'Nenhum repositório compatível. Solicite a criação a uma pessoa autorizada.',
  available:
    'Nenhum repositório compatível. Revise o modelo antes de criar um repositório privado.',
};
function messageFor(error: unknown) {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  if (status === 403 || status === 404)
    return 'Seu acesso à entrega mudou. Consulte novamente ou fale com o administrador.';
  if (status === 409 || status === 400)
    return 'Os dados da entrega mudaram ou a prévia expirou. Consulte novamente e confira o modelo com o administrador.';
  return 'Não foi possível preparar a criação. Consulte novamente ou peça ao administrador para conferir o modelo e o acesso ao GitHub.';
}

export function RepositoryCreation({
  path,
  owner,
  suggested,
  creation,
  confirmationId,
  reload,
  refresh,
  onLinked,
}: Props) {
  const [preview, setPreview] = useState<RepositoryPreview | null>(null);
  const [attempt, setAttempt] = useState<Attempt | undefined>(
    creation === 'pending' && confirmationId
      ? { confirmationId, name: suggested }
      : undefined,
  );
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState<'preview' | 'confirm' | null>(null);
  const locked = useRef(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const pending = creation === 'pending' || !!attempt;
  const available = creation === 'available' && !pending;
  const endpoint = path.replace(/\/destination$/, '/repository');

  const request = useRepositoryPreview(endpoint);
  async function prepare() {
    if (locked.current) return;
    locked.current = true;
    setBusy('preview');
    setFailure('');
    try {
      const result = await request();
      if (
        result?.private !== true ||
        result.owner !== owner ||
        result.name !== suggested ||
        !result.template ||
        !result.confirmationId
      )
        throw new Error();
      setPreview(result);
    } catch (error) {
      setFailure(messageFor(error));
    } finally {
      locked.current = false;
      setBusy(null);
    }
  }

  async function confirm(expected: Attempt, editable: boolean) {
    if (locked.current) return;
    let keepOpen = false;
    const { confirmationId: id, name } = expected;
    locked.current = true;
    setBusy('confirm');
    setFailure('');
    try {
      const response = await api.post<SavedDestination | { pending: true }>(
        endpoint + '/confirm',
        { confirmationId: id },
        requestOptions,
      );
      const linked = response.data;
      if (
        response.status === 200 &&
        linked &&
        'repository' in linked &&
        linked.owner === owner &&
        linked.repository === name
      ) {
        onLinked(linked);
      } else {
        setAttempt({ confirmationId: id, name });
        if (response.status === 202) refresh();
      }
    } catch (error) {
      // Uma falha de transporte não garante que o GitHub deixou de criar o repositório.
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (editable && status === 409) {
        keepOpen = true;
        return 'conflict' as const;
      }
      if (status && [400, 401, 403, 404, 409].includes(status))
        setFailure(messageFor(error));
      else setAttempt({ confirmationId: id, name });
    } finally {
      if (!keepOpen) setPreview(null);
      setBusy(null);
      locked.current = false;
    }
    return undefined;
  }

  return (
    <div className="mt-2 space-y-3">
      {failure ? (
        <p role="alert" className="text-sm text-red-700">
          {failure}
        </p>
      ) : pending ? (
        <p role="status" className="text-sm text-gray-700">
          {attempt
            ? 'Vínculo pendente. Retome para verificar a criação no GitHub sem enviar outro pedido.'
            : 'Vínculo pendente. Aguarde a conclusão pelo responsável e consulte novamente.'}
        </p>
      ) : creation ? (
        <p className="text-sm text-gray-700">{creationHint[creation]}</p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        {available && !failure && (
          <EzButton
            ref={trigger}
            size="small"
            leftIcon={GitBranch}
            label="Criar repositório"
            aria-haspopup="dialog"
            loading={busy === 'preview'}
            onClick={prepare}
          />
        )}
        {attempt && !failure && (
          <EzButton
            size="small"
            label="Retomar vínculo"
            loading={busy === 'confirm'}
            onClick={() => void confirm(attempt, false)}
          />
        )}
        <EzButton
          variant="secondary"
          className="text-brand-800"
          label="Consultar novamente"
          size="small"
          leftIcon={RefreshCw}
          disabled={!!busy}
          onClick={reload}
        />
      </div>
      {preview && (
        <RepositoryPreviewDialog
          initial={preview}
          request={request}
          busy={busy === 'confirm'}
          confirm={confirm}
          cancel={() => {
            setPreview(null);
            trigger.current?.focus();
          }}
        />
      )}
    </div>
  );
}
