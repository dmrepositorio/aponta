import { Dispatch, SetStateAction } from 'react';
import { EzAlert, EzDialog } from '../ds';

// Diálogos da tela de usuários: descartar alterações e confirmar Ativar/Inativar em lote. São um
// fragmento, para o DOM e a ordem dos dois diálogos serem os de antes; o estado fica na página
// (issue 653, divisão da UsersPage sem mudar comportamento).

interface UsersPageDialogsProps {
  discardAction: (() => void) | null;
  setDiscardAction: Dispatch<SetStateAction<(() => void) | null>>;
  batch: boolean | null;
  setBatch: Dispatch<SetStateAction<boolean | null>>;
  selected: { length: number };
  confirmBatch: () => void;
  includesSelf: boolean;
  includesAdmin: boolean;
}

export function UsersPageDialogs({
  discardAction,
  setDiscardAction,
  batch,
  setBatch,
  selected,
  confirmBatch,
  includesSelf,
  includesAdmin,
}: UsersPageDialogsProps) {
  return (
    <>
      <EzDialog
        open={discardAction !== null}
        variant="warning"
        title="Descartar alterações?"
        message="As alterações não salvas deste usuário serão perdidas."
        onCancel={() => setDiscardAction(null)}
        onConfirm={() => {
          const action = discardAction;
          setDiscardAction(null);
          action?.();
        }}
      />

      <EzDialog
        open={batch !== null}
        variant={batch ? 'info' : 'warning'}
        title={batch ? 'Ativar usuários?' : 'Inativar usuários?'}
        message={`${batch ? 'Ativar' : 'Inativar'} ${selected.length} ${selected.length === 1 ? 'usuário' : 'usuários'}. ${
          batch
            ? 'Eles voltam a poder acessar o Aponta.'
            : 'Eles perdem o acesso ao Aponta na hora.'
        }`}
        onCancel={() => setBatch(null)}
        onConfirm={confirmBatch}
      >
        {batch === false && includesSelf && (
          <EzAlert variant="warning" className="mt-3">
            Você não pode inativar a si mesmo.
          </EzAlert>
        )}
        {batch === false && includesAdmin && (
          <EzAlert variant="warning" className="mt-3">
            A seleção inclui administradores. O último administrador ativo não
            pode ser inativado.
          </EzAlert>
        )}
      </EzDialog>
    </>
  );
}
