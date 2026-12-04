import { Dispatch, SetStateAction } from 'react';
import { EzButton } from '../ds';
import { UserListItem } from '../../hooks/useUsers';

// Barra Ativar/Inativar da lista de usuários. A seleção, a confirmação e a mutação ficam na página,
// porque o diálogo de confirmação e a chave da grade dependem delas
// (issue 653, divisão da UsersPage sem mudar comportamento).

const SELECT_HINT = 'Marque usuários na grade para ativar ou inativar.';

interface UsersPageBatchBarProps {
  selected: UserListItem[];
  setUsersActive: { isPending: boolean };
  setBatch: Dispatch<SetStateAction<boolean | null>>;
}

export function UsersPageBatchBar({
  selected,
  setUsersActive,
  setBatch,
}: UsersPageBatchBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-3 py-1.5">
      <EzButton
        type="button"
        variant="secondary"
        size="small"
        label="Ativar"
        disabled={selected.length === 0 || setUsersActive.isPending}
        disabledReason={selected.length === 0 ? SELECT_HINT : undefined}
        onClick={() => setBatch(true)}
      />
      <EzButton
        type="button"
        variant="secondary"
        size="small"
        label="Inativar"
        disabled={selected.length === 0 || setUsersActive.isPending}
        disabledReason={selected.length === 0 ? SELECT_HINT : undefined}
        onClick={() => setBatch(false)}
      />
      <span aria-live="polite" className="text-xs text-gray-600">
        {selected.length > 0 && `${selected.length} selecionado(s)`}
      </span>
    </div>
  );
}
