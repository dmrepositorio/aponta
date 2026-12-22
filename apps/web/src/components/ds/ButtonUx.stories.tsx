import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { FileText, LockKeyhole, Trash2 } from 'lucide-react';
import { EzActionsButton } from './EzActionsButton';
import { EzButton } from './EzButton';
import { EzDialog } from './EzDialog';
import { EzSplitButton } from './EzSplitButton';
import { EzTextArea } from './EzTextArea';

function DraftActions() {
  const [note, setNote] = useState(
    'A equipe de suporte está verificando o acesso da filial Norte.',
  );
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const discard = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const save = (message: string) => {
    if (saving || !note.trim()) return;
    setSaving(true);
    setFeedback('Salvando…');
    timer.current = setTimeout(() => {
      setSaving(false);
      setFeedback(message);
    }, 1100);
  };
  const insertTemplate = (text: string) => {
    setNote((previous) => (previous.trim() ? previous + '\n' + text : text));
    setFeedback('Modelo adicionado à nota.');
    editor.current?.focus();
  };
  const locked = saving || !note.trim();
  return (
    <main className="min-h-screen bg-gray-50 p-3 sm:p-8">
      <article className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-gray-600">Chamado #1042</p>
            <h1 className="mt-1 text-xl font-semibold text-gray-900">
              Acesso à rede
            </h1>
          </div>
          <EzActionsButton
            label="Modelos"
            disabled={saving}
            actions={[
              {
                label: 'Solicitar informações',
                icon: <FileText size={16} />,
                onClick: () =>
                  insertTemplate('Solicitar a mensagem de erro ao cliente.'),
              },
              {
                label: 'Agendar retorno com o responsável da unidade',
                icon: <FileText size={16} />,
                onClick: () =>
                  insertTemplate(
                    'Agendar retorno com o responsável da unidade.',
                  ),
              },
            ]}
          />
        </header>
        <div className="my-5 border-t border-gray-100" />
        <EzTextArea
          ref={editor}
          label="Nota interna"
          rows={4}
          value={note}
          readOnly={saving}
          onChange={(e) => {
            setNote(e.target.value);
            setFeedback('');
          }}
          message="Demonstração local. Nenhuma alteração será enviada."
        />
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <EzButton
            ref={discard}
            aria-label="Descartar rascunho"
            variant="tertiary"
            size="small"
            leftIcon={Trash2}
            disabled={locked}
            onClick={() => setConfirmDiscard(true)}
            className="text-red-600 hover:bg-red-100 hover:text-red-700"
          />
          <EzSplitButton
            label="Salvar nota"
            disabled={!note.trim()}
            loading={saving}
            onClick={() => save('Nota salva na demonstração.')}
            actions={[
              {
                label: 'Salvar e acompanhar chamado',
                onClick: () =>
                  save('Nota salva. Você está acompanhando o chamado.'),
              },
              {
                label: 'Salvar e encerrar',
                disabled: true,
                icon: <LockKeyhole size={16} />,
                onClick: () => undefined,
              },
              {
                label: 'Salvar como modelo',
                onClick: () => save('Modelo salvo na demonstração.'),
              },
            ]}
          />
        </div>
        <p role="status" className="mt-3 min-h-5 text-sm text-brand-700">
          {feedback}
        </p>
      </article>
      <EzDialog
        open={confirmDiscard}
        variant="danger"
        title="Descartar rascunho?"
        message="O texto da nota interna será apagado."
        confirmLabel="Descartar"
        onCancel={() => {
          setConfirmDiscard(false);
          discard.current?.focus();
        }}
        onConfirm={() => {
          setConfirmDiscard(false);
          setNote('');
          setFeedback('Rascunho descartado.');
          editor.current?.focus();
        }}
      />
    </main>
  );
}
export default {
  title: 'DS/Leis de UI/Botões',
  component: DraftActions,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof DraftActions>;
export const NotaInterna: StoryObj<typeof DraftActions> = {};
