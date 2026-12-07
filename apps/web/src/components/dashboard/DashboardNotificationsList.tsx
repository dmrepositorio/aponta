// Últimas notificações do Painel (issue 670).
import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { EmptyState } from './DashboardCards';

export const RELATIVE_TIME = new Intl.RelativeTimeFormat('pt-BR', {
  numeric: 'auto',
});

/** "há 2 horas"; empty when the timestamp is missing or invalid. */
export function formatRelativeTime(iso?: string) {
  const time = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(time)) return '';
  const minutes = Math.round((time - Date.now()) / 60000);
  if (Math.abs(minutes) < 60)
    return RELATIVE_TIME.format(Math.min(minutes, 0), 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return RELATIVE_TIME.format(hours, 'hour');
  return RELATIVE_TIME.format(Math.round(hours / 24), 'day');
}

export function NotificationsList({
  items,
}: {
  items?: { id: string; protocol: string; title: string; createdAt?: string }[];
}) {
  if (!items || items.length === 0) return <EmptyState />;
  return (
    <div
      role="region"
      aria-label="Últimas notificações"
      tabIndex={0}
      className="max-h-48 overflow-y-auto ez-focus rounded-md"
    >
      <ul className="space-y-1">
        {items.map((notif) => {
          const when = formatRelativeTime(notif.createdAt);
          return (
            <li key={notif.id}>
              <Link
                to={`/tickets/${notif.id}`}
                className="flex items-start gap-2.5 rounded-md py-1.5 text-[13px] transition-colors hover:bg-gray-80 ez-focus"
              >
                <Bell
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-gray-400 mt-0.5 shrink-0"
                />
                <div className="min-w-0">
                  <span className="font-mono text-brand-700 font-bold mr-1.5 text-[12px]">
                    {notif.protocol}
                  </span>
                  <span className="text-gray-700">{notif.title}</span>
                  {when && (
                    <span className="block text-[12px] text-gray-500">
                      {when}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
