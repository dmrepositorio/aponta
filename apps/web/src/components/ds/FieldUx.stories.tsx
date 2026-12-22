import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { EzDateInput } from './EzDateInput';
import { EzTimeInput } from './EzTimeInput';
import { EzDateTimeInput } from './EzDateTimeInput';
import { EzTextInput } from './EzTextInput';
import { EzTextArea } from './EzTextArea';

function AppointmentFields() {
  const [date, setDate] = useState('2026-10-15');
  const [time, setTime] = useState('10:00');
  const [end, setEnd] = useState('2026-10-15T09:30');
  const invalid = Boolean(date && time && end && end <= date + 'T' + time);

  return (
    <main className="min-h-screen bg-gray-50 px-3 py-6 sm:p-8">
      <section className="rounded-[16px] border border-gray-200 bg-white p-4 sm:p-6">
        <h1 className="text-xl font-semibold text-gray-900">
          Agendar atendimento
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Ajuste o término para depois do início. Os dados ficam nesta
          demonstração.
        </p>
        <div className="mt-6 grid grid-cols-1 items-start gap-5 md:grid-cols-2 xl:grid-cols-4">
          <EzTextInput
            label="Assunto"
            defaultValue="Revisão de acessos"
            required
            className="md:col-span-2"
          />
          <EzDateInput
            label="Data de início"
            value={date}
            required
            onChange={(e) => setDate(e.target.value)}
          />
          <EzTimeInput
            label="Hora de início"
            value={time}
            required
            onChange={(e) => setTime(e.target.value)}
          />
          <EzTextArea
            label="Observações"
            className="md:col-span-2"
            defaultValue="Conferir permissões da filial Norte."
          />
          <EzDateTimeInput
            label="Término"
            required
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            hasError={invalid}
            message={
              invalid
                ? 'Escolha um término posterior ao início.'
                : 'Use o horário local.'
            }
          />
        </div>
      </section>
    </main>
  );
}
export default {
  title: 'DS/Leis de UI/Campos',
  component: AppointmentFields,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AppointmentFields>;
export const Agendamento: StoryObj<typeof AppointmentFields> = {};
