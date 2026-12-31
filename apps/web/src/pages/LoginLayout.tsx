import { type ReactNode, type CSSProperties, useEffect, useState } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { loginCampaigns } from './loginCampaigns';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Play,
  Pause,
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

const count = loginCampaigns.length;

export function LoginLayout({ children }: { children: ReactNode }) {
  const narrow = useMediaQuery('(width < 62rem)');
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const playing = !paused && !narrow && !reduced;
  const campaign = loginCampaigns[index];

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setIndex((current) => (current + 1) % count);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [playing]);

  function move(offset: number) {
    setPaused(true);
    setIndex((current) => (current + offset + count) % count);
  }

  return (
    <div className="login-layout bg-gray-80 text-gray-900">
      {/* A primeira tabulação deve levar ao formulário, antes dos controles da campanha. */}
      <main
        className="flex items-center justify-center px-4 py-6 sm:px-8"
        onFocusCapture={() => setPaused(true)}
      >
        {children}
      </main>
      <aside
        className="login-story"
        aria-label="Atendimento no Aponta"
        style={
          { '--campaign-photo': 'url(' + campaign.photo + ')' } as CSSProperties
        }
      >
        <ApontaBrand placement="login" />
        <div className="login-feature">
          <div
            className="login-message"
            key={index}
            aria-live={playing ? 'off' : 'polite'}
          >
            <p>
              {campaign.title}
              <br />
              <span>{campaign.highlight}</span>
            </p>
            <p>{campaign.detail}</p>
          </div>
          <div className="login-controls">
            {!reduced && (
              <button
                type="button"
                onClick={() => setPaused(!paused)}
                aria-label={paused ? 'Retomar banners' : 'Pausar banners'}
              >
                {paused ? <Play /> : <Pause />}
              </button>
            )}
            <button
              type="button"
              aria-label="Banner anterior"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <span>
              {index + 1} / {count}
            </span>
            <button
              type="button"
              aria-label="Próximo banner"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </div>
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
    </div>
  );
}
