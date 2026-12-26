import { useState, useEffect } from 'react';
import { LockKeyhole } from 'lucide-react';
import { isAxiosError } from 'axios';
import type {
  RepositoryPreview,
  useRepositoryPreview,
} from './useRepositoryPreview';
import { EzDialog, EzTextInput } from '../ds';
import { validSegment, formatHint } from './repositorySegment';

interface Props {
  initial: RepositoryPreview;
  request: ReturnType<typeof useRepositoryPreview>;
  busy: boolean;
  confirm: (
    review: RepositoryPreview,
    editable: boolean,
  ) => Promise<'conflict' | undefined>;
  cancel: () => void;
}
const conflict =
  'Não foi possível usar esse nome. Ajuste a especialidade ou consulte os destinos novamente.';
const unavailable =
  'Não foi possível validar a prévia. Edite a especialidade ou cancele e consulte novamente.';

function consistent(
  initial: RepositoryPreview,
  updated: RepositoryPreview,
  name: string,
  specialty: string,
) {
  return (
    updated?.private === true &&
    updated.name === name &&
    updated.owner === initial.owner &&
    updated.template === initial.template &&
    updated.prefix === initial.prefix &&
    updated.acronym === initial.acronym &&
    (updated.specialty ?? '') === specialty &&
    !!updated.confirmationId &&
    updated.confirmationId !== initial.confirmationId
  );
}

function useSpecialty(initial: RepositoryPreview, request: Props['request']) {
  const [draft, setDraft] = useState<string | null>(null);
  const [validated, setValidated] = useState<RepositoryPreview | null>(initial);
  const [error, setError] = useState('');
  const editable =
    !!initial.prefix && !!initial.acronym && initial.specialty !== undefined;
  const specialty = draft ?? initial.specialty ?? '';
  const invalid = !!specialty && !validSegment(specialty);
  const name =
    draft === null
      ? initial.name
      : [initial.prefix, draft, initial.acronym].filter(Boolean).join('-');
  function edit(value: string) {
    const normalized = value.toLowerCase();
    if (normalized === draft) return;
    setValidated(null);
    setError('');
    setDraft(normalized);
  }
  function reject() {
    setValidated(null);
    setError(conflict);
  }
  useEffect(() => {
    if (draft === null || invalid) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      try {
        const updated = await request(draft, signal);
        if (signal.aborted) return;
        if (!consistent(initial, updated, name, draft)) throw new Error();
        setValidated(updated);
      } catch (reason) {
        if (!signal.aborted)
          setError(
            isAxiosError(reason) && reason.response?.status === 409
              ? conflict
              : unavailable,
          );
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, invalid, name, request, initial]);
  return { editable, specialty, invalid, name, error, validated, edit, reject };
}

export function RepositoryPreviewDialog({
  initial,
  request,
  busy,
  confirm,
  cancel,
}: Props) {
  const review = useSpecialty(initial, request);
  const { editable, validated, invalid, error } = review;
  const fields = [
    ['Organização', initial.owner],
    ['Modelo', initial.template],
    ['Visibilidade', 'Privada'],
  ];
  async function submit() {
    if (!validated || busy) return;
    if ((await confirm(validated, editable)) === 'conflict') review.reject();
  }
  return (
    <EzDialog
      open
      title="Criar repositório privado"
      message="Confira os dados antes de criar o repositório no GitHub e vinculá-lo à entrega."
      confirmLabel="Confirmar criação"
      confirmDisabled={!validated}
      confirmLoading={busy}
      lockWhileLoading
      onConfirm={submit}
      onCancel={cancel}
    >
      <div className="mt-4 space-y-3">
        {editable && (
          <EzTextInput
            label="Nome do repositório (opcional)"
            placeholder="Ex. fiscal"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            value={review.specialty}
            disabled={busy}
            onChange={(event) => review.edit(event.target.value)}
            hasError={invalid}
            message={
              invalid
                ? formatHint
                : 'O prefixo e o acrônimo do cliente são fixos.'
            }
          />
        )}
        <dl className="divide-y divide-gray-200 rounded-control border border-gray-200 bg-gray-90/50 px-4">
          <div className="py-2.5">
            <dt className="text-xs text-gray-600">Repositório</dt>
            <dd
              aria-live="polite"
              className="mt-0.5 font-mono font-semibold text-gray-900 [overflow-wrap:anywhere]"
            >
              {invalid ? '—' : review.name}
            </dd>
          </div>
          {fields.map(([label, value]) => (
            <div
              key={label}
              className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2.5"
            >
              <dt className="text-gray-600">{label}</dt>
              <dd className="flex items-center gap-1.5 font-semibold text-gray-900 [overflow-wrap:anywhere]">
                {label === 'Visibilidade' && (
                  <LockKeyhole size={14} aria-hidden />
                )}
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {error ? (
          <p role="alert" className="text-sm text-red-700">
            {error}
          </p>
        ) : !validated && !invalid ? (
          <p role="status" className="text-sm text-gray-700">
            Validando nome no GitHub…
          </p>
        ) : null}
      </div>
    </EzDialog>
  );
}
