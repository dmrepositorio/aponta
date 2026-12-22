import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { TicketForm } from '../tickets/TicketForm';

function createDemoClient() {
  const client = new QueryClient({
    defaultOptions: { queries: { enabled: false, retry: false } },
  });
  client.setQueryData(
    ['organizations', { active: true }],
    [{ id: 'empresa', name: 'Empresa Exemplo' }],
  );
  client.setQueryData(
    ['users'],
    [{ id: 'ana', name: 'Ana Lima', organizationId: 'empresa' }],
  );
  client.setQueryData(
    ['service-desks'],
    [
      { id: 'ti', name: 'Suporte de TI' },
      { id: 'financeiro', name: 'Financeiro', requireAttachments: true },
    ],
  );
  return client;
}

function FormDemo() {
  const [client] = useState(createDemoClient);
  const [sequence, setSequence] = useState(0);
  const [feedback, setFeedback] = useState('');
  return (
    <QueryClientProvider client={client}>
      <main className="min-h-dvh w-full bg-gray-80 p-2 sm:p-4 lg:p-6">
        <h1 className="text-xl font-semibold text-gray-900">Novo chamado</h1>
        <p className="mb-4 text-sm text-gray-700" role="status">
          {feedback ||
            'Demonstração com dados fictícios. Nenhum chamado será enviado.'}
        </p>
        <TicketForm
          key={sequence}
          onSubmit={({ saveAndNew }) => {
            setFeedback(
              saveAndNew
                ? 'Envio simulado. Formulário reiniciado.'
                : 'Envio simulado. Nenhum chamado foi criado.',
            );
            if (saveAndNew) setSequence((previous) => previous + 1);
          }}
        />
      </main>
    </QueryClientProvider>
  );
}

export default {
  title: 'DS/Leis de UI/Formulários',
  id: 'ds-leis-de-ui-formularios',
  component: FormDemo,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof FormDemo>;

export const NovoChamado: StoryObj<typeof FormDemo> = {};
