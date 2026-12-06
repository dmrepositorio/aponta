// Resultado do lote de exclusão: quantas saíram e o motivo de cada falha (issue 666).
import { EzAlert } from '../ds';
import type { DeleteSummary } from './serviceDesksPageCommon';

/** MSA-02: resumo do lote ('1 excluída, 1 falhou'); o motivo de cada falha vem da API. */
function deleteSummaryText({ deleted, failures }: DeleteSummary): string {
  const done = `${deleted} ${deleted === 1 ? 'excluída' : 'excluídas'}`;
  const failed = `${failures.length} ${failures.length === 1 ? 'falhou' : 'falharam'}`;
  return `${done}, ${failed}`;
}

export function ServiceDesksDeleteSummaryAlert({
  deleteSummary,
  setDeleteSummary,
}: {
  deleteSummary: DeleteSummary;
  setDeleteSummary: (value: DeleteSummary | null) => void;
}) {
  return (
    <EzAlert variant="error" onClose={() => setDeleteSummary(null)}>
      <p className="font-medium">{deleteSummaryText(deleteSummary)}</p>
      <ul className="mt-1 list-disc pl-5">
        {deleteSummary.failures.map((failure) => (
          <li key={failure.id}>{`${failure.name}: ${failure.message}`}</li>
        ))}
      </ul>
    </EzAlert>
  );
}
