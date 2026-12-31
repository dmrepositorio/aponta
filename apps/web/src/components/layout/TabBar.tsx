import { X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTabs, type AppTab } from '../../contexts/TabsContext';
import { cn } from '../ds/utils';
import { NAV_ITEMS } from './Sidebar';

/**
 * Workspace tab strip (TiFlux parity): shows every internally-opened tab
 * (the "Chamados" home tab plus any ticket/Busca avançada tabs opened
 * via `useOpenInTab`). Any tab closes except the last one left.
 * Only reflects react-router navigation — it never
 * mounts more than the currently-active route's page (see SPEC R5).
 */
export function TabBar() {
  const { tabs, closeTab, closeAllTabs } = useTabs();
  const canClose = tabs.length > 1;
  const location = useLocation();
  const navigate = useNavigate();
  // Rota fora das abas: mostra uma aba ativa transitória (título do menu lateral), fora do sessionStorage e sem fechar.
  const transientTitle = tabs.some((tab) => tab.path === location.pathname)
    ? undefined
    : NAV_ITEMS.find((item) => item.to === location.pathname)?.label;
  const shownTabs: Array<AppTab & { transient?: boolean }> = transientTitle
    ? [
        ...tabs,
        {
          id: location.pathname,
          path: location.pathname,
          title: transientTitle,
          transient: true,
        },
      ]
    : tabs;

  return (
    <div className="flex items-center border-b border-gray-200 bg-surface pr-3">
      <div
        role="tablist"
        aria-label="Abas abertas"
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-3 pt-2"
      >
        {shownTabs.map((tab) => {
          const isActive = location.pathname === tab.path;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() =>
                navigate({ pathname: tab.path, search: tab.search })
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  navigate({ pathname: tab.path, search: tab.search });
                }
              }}
              className={cn(
                'flex max-w-[220px] shrink-0 cursor-pointer items-center gap-2 rounded-t-[8px] border border-b-0 px-3 py-1.5 text-[13px] font-medium transition-colors',
                isActive
                  ? 'border-brand-200 bg-brand-100 text-brand-700'
                  : 'border-transparent text-gray-500 hover:bg-gray-90',
              )}
            >
              <span className="truncate" id={`tab-title-${tab.id}`}>
                {tab.title}
              </span>
              {canClose && !tab.transient && (
                <button
                  type="button"
                  // A generic, constant accessible NAME keeps this button from
                  // ever colliding with another control on the page named
                  // after the tab's title (e.g. a "Busca avançada" toggle
                  // button) — `aria-label={"Fechar " + tab.title}` used to
                  // make `getByRole('button', { name: 'Busca avançada' })`
                  // resolve to two elements once that tab was open. The title
                  // is still conveyed to screen readers via the DESCRIPTION
                  // (aria-describedby), which role-name queries don't match.
                  aria-label="Fechar aba"
                  aria-describedby={`tab-title-${tab.id}`}
                  onClick={(event) => {
                    event.stopPropagation();
                    closeTab(tab.path);
                  }}
                  className="shrink-0 rounded-sm p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {/* Fora do tablist, que só pode conter abas, e sempre visível com a barra rolada. */}
      {canClose && (
        <button
          type="button"
          onClick={closeAllTabs}
          className="shrink-0 rounded-[8px] px-2 py-1 text-[13px] font-medium text-gray-600 hover:bg-gray-90 hover:text-gray-900"
        >
          Fechar todas
        </button>
      )}
    </div>
  );
}

export default TabBar;
