import type { Meta, StoryObj } from '@storybook/react-vite';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Send, Ticket } from 'lucide-react';
import { EzButton } from './EzButton';
import { EzActionsButton } from './EzActionsButton';
import { EzTextInput } from './EzTextInput';
import { EzTextArea } from './EzTextArea';
import { useForm } from 'react-hook-form';
import type { TicketFormValues } from '../tickets/TicketForm';
import { TicketFormClassificationFields } from '../tickets/TicketFormClassificationFields';
import { EzFieldset } from './EzFieldset';
import { EzCheck } from './EzCheck';

function TicketExample({ failOnce }: { failOnce: boolean }) {
  const {
    control,
    setError: setFieldError,
    clearErrors,
    getValues,
    formState: { errors },
  } = useForm<TicketFormValues>({
    defaultValues: { serviceDeskId: '', priority: 'MEDIUM' },
  });
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [error, setError] = useState(false);
  const [stage, setStage] = useState<'editing' | 'sending' | 'failed' | 'sent'>(
    'editing',
  );
  const input = useRef<HTMLInputElement>(null);
  const success = useRef<HTMLHeadingElement>(null);
  const attempted = useRef(false);

  useEffect(() => {
    if (stage === 'sent') success.current?.focus();
    if (stage !== 'sending') return;
    const timer = setTimeout(() => {
      setStage(failOnce && !attempted.current ? 'failed' : 'sent');
      attempted.current = true;
    }, 1200);
    return () => clearTimeout(timer);
  }, [stage, failOnce]);

  const busy = stage === 'sending';
  const presets = [
    'Não consigo acessar o sistema',
    'Preciso de ajuda com um relatório',
  ];

  return (
    <main className="w-full min-h-dvh bg-gray-80 p-2 sm:p-4 lg:p-6">
      <section className="w-full rounded-card border border-gray-100 bg-white p-4 text-gray-900 shadow-card sm:p-6 md:p-8">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-brand-700">
          <Ticket aria-hidden="true" size={18} /> Atendimento
        </div>
        {stage === 'sent' ? (
          <div role="status">
            <h1
              ref={success}
              tabIndex={-1}
              className="flex items-center gap-2 text-xl font-semibold"
            >
              <CheckCircle2 aria-hidden="true" className="text-brand-700" />{' '}
              Chamado enviado
            </h1>
            <p className="mt-3 break-words text-sm">{subject}</p>
            <p className="mt-2 text-sm text-gray-500">
              Acompanhe a resposta em Meus chamados.
            </p>
          </div>
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              if (!subject.trim()) {
                setError(true);
                input.current?.focus();
                return;
              }
              if (!getValues('serviceDeskId')) {
                setFieldError('serviceDeskId', {
                  message: 'Selecione uma mesa de serviço.',
                });
                return;
              }
              clearErrors('serviceDeskId');
              setStage('sending');
            }}
            className="flex flex-col gap-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-xl font-semibold">Novo chamado</h1>
              <EzActionsButton
                label="Modelos"
                align="right"
                disabled={busy || !!subject.trim()}
                actions={presets.map((label) => ({
                  label,
                  onClick: () => {
                    setSubject(label);
                    setError(false);
                    input.current?.focus();
                  },
                }))}
              />
            </div>
            <TicketFormClassificationFields
              control={control}
              errors={errors}
              isClientRole={false}
              disabled={busy}
              orgOptions={[
                { label: 'Empresa Exemplo', value: 'demo' },
                { label: 'Filial Norte', value: 'filial' },
              ]}
              requesterOptions={[
                { label: 'Ana Lima', value: 'ana' },
                { label: 'João Silva', value: 'joao' },
              ]}
              availableDesks={[
                { id: 'ti', name: 'Suporte de TI' },
                { id: 'financeiro', name: 'Financeiro' },
              ]}
              availablePriorities={[
                { ticketPriority: 'LOW' },
                { ticketPriority: 'MEDIUM' },
                { ticketPriority: 'HIGH' },
                { ticketPriority: 'CRITICAL' },
              ]}
            />
            <EzFieldset legend="Detalhes do chamado">
              <EzTextInput
                ref={input}
                required
                label="Assunto"
                value={subject}
                disabled={busy}
                onChange={(event) => {
                  setSubject(event.target.value);
                  setError(false);
                }}
                hasError={error}
                message={
                  error
                    ? 'Informe o assunto para enviar o chamado.'
                    : 'Resuma o problema em uma frase.'
                }
              />
              <EzTextArea
                label="Detalhes (opcional)"
                rows={5}
                disabled={busy}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                message="A equipe usará estes detalhes para investigar o problema. Não inclua senhas."
              />
            </EzFieldset>
            <EzCheck label="Receber atualizações por e-mail" disabled={busy} />
            {stage === 'failed' && (
              <p className="text-sm text-red-700" role="alert">
                O envio falhou. Seus dados estão preservados neste formulário.
              </p>
            )}
            <div className="flex justify-end border-t border-gray-100 pt-4">
              <EzButton
                type="submit"
                className="w-full sm:w-auto"
                leftIcon={Send}
                loading={busy}
                label={
                  busy
                    ? 'Enviando…'
                    : stage === 'failed'
                      ? 'Tentar novamente'
                      : 'Enviar chamado'
                }
              />
            </div>
          </form>
        )}
      </section>
    </main>
  );
}

const meta = {
  title: 'DS/Leis de UI/Novo chamado',
  component: TicketExample,
  parameters: { layout: 'fullscreen' },
  args: { failOnce: false },
} satisfies Meta<typeof TicketExample>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Envio: Story = {};
export const Recuperacao: Story = { args: { failOnce: true } };
