import type { ReactNode } from 'react';
import {
  CalendarDays,
  CircleCheck,
  Clock3,
  MessagesSquare,
  Ticket,
} from 'lucide-react';
import { ApontaBrand } from '../components/ApontaBrand';
import './LoginLayout.css';

const steps = [
  { icon: Ticket, label: 'Chamado' },
  { icon: CalendarDays, label: 'Agenda' },
  { icon: MessagesSquare, label: 'Atendimento' },
  { icon: Clock3, label: 'Apontamento' },
  { icon: CircleCheck, label: 'Resolução' },
];

export function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="login-layout bg-gray-80 text-gray-900">
      <aside className="login-story" aria-label="Atendimento no Aponta">
        <ApontaBrand placement="login" />
        <div className="login-message">
          <p>
            Do chamado
            <br />
            <span>à resolução.</span>
          </p>
          <p>
            Acompanhe prazos, registre horas e converse com a equipe em um só
            lugar.
          </p>
        </div>
        <ol className="login-steps">
          {steps.map(({ icon: Icon, label }) => (
            <li key={label}>
              <span>
                <Icon aria-hidden="true" strokeWidth={1.7} />
              </span>
              {label}
            </li>
          ))}
        </ol>
      </aside>
      <main className="flex items-center justify-center px-4 py-6 sm:px-8">
        {children}
      </main>
    </div>
  );
}
