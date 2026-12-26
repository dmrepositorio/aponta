import { isAxiosError } from 'axios';
import { EzButton, EzSelect } from '../ds';

export interface IssueDestination {
  deliveryId: string;
  typeName: string;
  repository: string;
}

export function issueConflictMessage(reason: unknown) {
  if (
    isAxiosError(reason) &&
    reason.response?.status === 409 &&
    reason.response.data?.message ===
      'Esta entrega possui issues vinculadas ou pendentes.'
  ) {
    return 'Esta entrega possui issues vinculadas ou pendentes. Confira a aba Issues e PRs.';
  }
  return undefined;
}

// Duas entregas Java podem compartilhar o repositório fiscal. O nome
// original da entrega é único no chamado e desambigua a escolha.
export function distinguishDeliveries(
  destinations: IssueDestination[],
  deliveries: { id: string; repositoryName: string }[],
) {
  return destinations.flatMap((option) => {
    const ambiguous = destinations.some(
      (other) =>
        other.deliveryId !== option.deliveryId &&
        other.repository === option.repository &&
        other.typeName === option.typeName,
    );
    if (!ambiguous) return [option];
    const delivery = deliveries.find((row) => row.id === option.deliveryId);
    return delivery
      ? [
          {
            ...option,
            typeName: option.typeName + ' (' + delivery.repositoryName + ')',
          },
        ]
      : [];
  });
}

export interface PendingIssue {
  deliveryId: string;
  repository: string;
  number: number;
}

export function issueUrl(issue: PendingIssue) {
  return 'https://github.com/' + issue.repository + '/issues/' + issue.number;
}

export function DeliveryChoice({
  choices,
  value,
  choose,
  disabled,
}: {
  choices: IssueDestination[];
  value: string;
  choose: (delivery: IssueDestination) => void;
  disabled?: boolean;
}) {
  return (
    <EzSelect
      required
      label="Entrega técnica"
      value={value}
      disabled={disabled}
      onChange={(event) => {
        const delivery = choices.find(
          (option) => option.deliveryId === event.target.value,
        );
        if (delivery) choose(delivery);
      }}
    >
      <option value="" disabled>
        Selecione a entrega
      </option>
      {choices.map(({ deliveryId, typeName, repository }) => (
        <option key={deliveryId} value={deliveryId}>
          {typeName} · {repository}
        </option>
      ))}
    </EzSelect>
  );
}

export function PendingIssues({
  issues,
  busy,
  resume,
}: {
  issues: PendingIssue[];
  busy: boolean;
  resume: (issue: PendingIssue) => void;
}) {
  return (
    <ul
      aria-label="Issues com vínculo pendente"
      className="divide-y divide-gray-200 rounded-control border border-gray-200"
    >
      {issues.map((issue) => (
        <li
          key={issueUrl(issue)}
          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
        >
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <p className="text-sm font-semibold">Vínculo pendente</p>
            <a
              href={issueUrl(issue)}
              target="_blank"
              rel="noopener noreferrer"
              className="ez-focus text-brand-800 underline"
            >
              Issue #{issue.number} · {issue.repository}
            </a>
          </div>
          <EzButton
            label="Retomar vínculo"
            disabled={busy}
            variant="secondary"
            size="small"
            onClick={() => resume(issue)}
          />
        </li>
      ))}
    </ul>
  );
}
