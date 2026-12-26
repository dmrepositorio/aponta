import { useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { api } from '../../lib/api';
import {
  EzAlert,
  EzButton,
  EzCheck,
  EzModal,
  EzSelect,
  EzTextInput,
} from '../ds';
import { apiErrorMessage } from '../organizations/organizationsPageErrors';

export interface DevelopmentType {
  id: string;
  name: string;
  prefix: string;
  aliases: string[];
  templateRepository?: string | null;
  active: boolean;
}
interface FormProps {
  types: DevelopmentType[];
  close: () => void;
  refresh: () => void;
}

function normalize(value: string) {
  return value.trim().toLowerCase();
}
function validSegment(value: string) {
  return value.length <= 32 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}
const formatHint =
  'Use até 32 letras sem acento, números ou hífens entre palavras.';

function useSave(refresh: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      refresh();
    } catch (reason) {
      setError(
        apiErrorMessage(
          reason,
          'Não foi possível salvar. Confira os dados e tente novamente.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, save };
}
function Actions({
  cancel,
  submit,
  label,
  busy,
  disabled,
}: {
  cancel: () => void;
  submit: () => void;
  label: string;
  busy: boolean;
  disabled: boolean;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <EzButton
        label="Cancelar"
        type="button"
        variant="secondary"
        className="text-brand-800"
        onClick={cancel}
        disabled={busy}
      />
      <EzButton
        label={label}
        type="button"
        onClick={submit}
        disabled={disabled || busy}
        loading={busy}
      />
    </div>
  );
}

export function DeliveryForm({
  types,
  acronym,
  endpoint,
  close,
  refresh,
}: FormProps & { acronym: string; endpoint: string }) {
  const [typeId, setTypeId] = useState(types.length === 1 ? types[0].id : '');
  const [specialty, setSpecialty] = useState('');
  const { busy, error, save } = useSave(refresh);
  const type = types.find((item) => item.id === typeId);
  const segment = normalize(specialty);
  const invalid = !!segment && !validSegment(segment);
  function submit() {
    if (!type || invalid) return;
    void save(() =>
      api.post(endpoint, {
        typeId,
        ...(segment ? { specialty: segment } : {}),
      }),
    );
  }
  return (
    <EzModal
      isOpen
      title="Nova entrega"
      maxWidth="lg"
      className="max-h-dvh sm:max-h-[90dvh]"
      onClose={() => {
        if (!busy) close();
      }}
      preventOutsideClose
      footer={
        <Actions
          cancel={close}
          submit={submit}
          label="Adicionar entrega"
          busy={busy}
          disabled={!type || invalid}
        />
      }
    >
      <div className="space-y-4">
        {error && <EzAlert variant="error">{error}</EzAlert>}
        <EzSelect
          label="Tipo de desenvolvimento"
          required
          disabled={busy}
          value={typeId}
          onChange={(e) => setTypeId(e.target.value)}
        >
          <option value="" disabled>
            Selecione o tipo
          </option>
          {types.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </EzSelect>
        <EzTextInput
          label="Especialidade (opcional)"
          placeholder="Ex. fiscal"
          maxLength={32}
          value={specialty}
          disabled={busy}
          onChange={(e) => setSpecialty(e.target.value)}
          hasError={invalid}
          message={
            invalid
              ? formatHint
              : 'Diferencia entregas do mesmo tipo para este cliente.'
          }
        />
        <div className="rounded-control border border-gray-200 bg-gray-50 p-4">
          <p className="text-xs text-gray-600">
            Nome sugerido para o repositório
          </p>
          <p
            aria-live="polite"
            className="mt-1 font-mono text-sm text-gray-900 [overflow-wrap:anywhere]"
          >
            {type && !invalid
              ? [type.prefix, segment, acronym].filter(Boolean).join('-')
              : '—'}
          </p>
        </div>
        <p className="text-sm text-gray-600">
          A entrega ficará registrada no chamado. Nenhum repositório será criado
          no GitHub.
        </p>
      </div>
    </EzModal>
  );
}

const blank: DevelopmentType = {
  id: '',
  name: '',
  prefix: '',
  aliases: [],
  active: true,
};
export function TypeCatalog({ types, close, refresh }: FormProps) {
  const [editing, setEditing] = useState<DevelopmentType | null>(null);
  if (editing)
    return (
      <TypeForm
        initial={editing}
        close={() => setEditing(null)}
        refresh={refresh}
      />
    );
  return (
    <EzModal
      isOpen
      title="Tipos de desenvolvimento"
      maxWidth="lg"
      className="max-h-dvh sm:max-h-[90dvh]"
      onClose={close}
      footer={
        <EzButton
          label="Novo tipo"
          leftIcon={Plus}
          onClick={() => setEditing(blank)}
        />
      }
    >
      <p className="mb-3 text-gray-600">
        Os prefixos valem para todos os clientes. Alterações se aplicam às novas
        entregas.
      </p>
      <ul className="divide-y divide-gray-200">
        {types.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between gap-2 py-3"
          >
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-semibold text-gray-900">
                {item.name}
                {!item.active && ' · Inativo'}
              </p>
              <p className="font-mono text-sm text-gray-700">{item.prefix}</p>
              {item.templateRepository && (
                <p className="text-sm text-gray-700">
                  Modelo · {item.templateRepository}
                </p>
              )}
              {item.aliases.length > 0 && (
                <p className="text-xs text-gray-600">
                  Também aceita {item.aliases.join(', ')}
                </p>
              )}
            </div>
            <EzButton
              label="Editar"
              aria-label={'Editar ' + item.name}
              variant="tertiary"
              className="shrink-0 text-brand-800"
              leftIcon={Pencil}
              size="small"
              onClick={() => setEditing(item)}
            />
          </li>
        ))}
      </ul>
    </EzModal>
  );
}

function TypeForm({
  initial,
  close,
  refresh,
}: Omit<FormProps, 'types'> & { initial: DevelopmentType }) {
  const [name, setName] = useState(initial.name);
  const [prefix, setPrefix] = useState(initial.prefix);
  const [alternate, setAlternate] = useState(initial.aliases.join(', '));
  const [template, setTemplate] = useState(initial.templateRepository ?? '');
  const modelName = template.trim();
  const invalidModel =
    !!modelName &&
    (!/^[a-z0-9][a-z0-9._-]{0,99}$/i.test(modelName) ||
      modelName.toLowerCase().endsWith('.git'));
  const [active, setActive] = useState(initial.active);
  const aliases = alternate.split(',').map(normalize).filter(Boolean);
  const aliasError =
    aliases.length > 20 ||
    aliases.some((alias) => !validSegment(alias)) ||
    new Set([normalize(prefix), ...aliases]).size !== aliases.length + 1;
  const { busy, error, save } = useSave(refresh);
  const valid = validSegment(normalize(prefix));
  function submit() {
    if (!name.trim() || !valid || invalidModel || aliasError) return;
    const payload = {
      name: name.trim(),
      prefix: normalize(prefix),
      aliases,
      ...(modelName !== (initial.templateRepository ?? '') && {
        templateRepository: modelName || null,
      }),
      active,
    };
    void save(() =>
      initial.id
        ? api.patch('/development-types/' + initial.id, payload)
        : api.post('/development-types', payload),
    );
  }
  return (
    <EzModal
      isOpen
      title={initial.id ? 'Editar tipo' : 'Novo tipo'}
      maxWidth="lg"
      className="max-h-dvh sm:max-h-[90dvh]"
      onClose={() => {
        if (!busy) close();
      }}
      preventOutsideClose
      footer={
        <Actions
          cancel={close}
          submit={submit}
          label="Salvar tipo"
          busy={busy}
          disabled={!name.trim() || !valid || invalidModel || aliasError}
        />
      }
    >
      <div className="space-y-4">
        {error && <EzAlert variant="error">{error}</EzAlert>}
        <EzTextInput
          label="Nome do tipo"
          required
          autoFocus
          value={name}
          disabled={busy}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
        />
        <EzTextInput
          label="Prefixo principal"
          required
          placeholder="Ex. snk-java"
          value={prefix}
          disabled={busy}
          maxLength={32}
          hasError={!!prefix && !valid}
          message={formatHint}
          onChange={(e) => setPrefix(e.target.value)}
        />
        <EzTextInput
          label="Prefixos alternativos"
          value={alternate}
          disabled={busy}
          hasError={aliasError}
          message={
            aliasError
              ? 'Use até 20 prefixos válidos, sem repetições.'
              : 'Separe por vírgula os prefixos usados em repositórios antigos.'
          }
          onChange={(e) => setAlternate(e.target.value)}
        />
        <EzTextInput
          label="Repositório modelo (opcional)"
          placeholder="Ex. template-snk-java"
          value={template}
          disabled={busy}
          maxLength={100}
          hasError={invalidModel}
          message={
            invalidModel
              ? 'Comece com letra ou número. Use letras sem acentos, números, ponto, hífen ou sublinhado, sem .git.'
              : 'Informe só o nome do modelo da organização. O acesso ao GitHub não é verificado aqui.'
          }
          onChange={(e) => setTemplate(e.target.value)}
        />
        <EzCheck
          label="Ativo para novas entregas"
          disabled={busy}
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
        />
      </div>
    </EzModal>
  );
}
