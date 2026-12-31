import { useAuthStore } from '../stores/authStore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export interface AppTab {
  /** Dedup key — always equal to `path`. */
  id: string;
  path: string;
  title: string;
  search?: string;
}

interface TabsContextValue {
  tabs: AppTab[];
  openTab: (path: string, title: string) => void;
  closeTab: (path: string) => void;
  /** Fecha tudo e volta para a aba inicial, Chamados. */
  closeAllTabs: () => void;
}

const STORAGE_KEY = 'aponta_tabs';

// Initial tab. Closable like any other (DMTE-501 reverts D2), except as the last one left.
const HOME_TAB: AppTab = {
  id: '/',
  path: '/',
  title: 'Chamados',
};

function loadTabs(key: string): AppTab[] {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return [HOME_TAB];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [HOME_TAB];
    return parsed;
  } catch {
    return [HOME_TAB];
  }
}

function persistTabs(key: string, tabs: AppTab[]): void {
  try {
    sessionStorage.setItem(key, JSON.stringify(tabs));
  } catch {
    // ignore storage errors (e.g. private mode quota)
  }
}

const TabsContext = createContext<TabsContextValue | null>(null);

export function TabsProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  // SessionApp remonta a árvore na troca de conta. Não restaurar títulos de outro usuário.
  const key = user
    ? STORAGE_KEY + JSON.stringify([user.sub, user.organizationId, user.role])
    : STORAGE_KEY;
  const [tabs, setTabs] = useState<AppTab[]>(() => loadTabs(key));

  useEffect(() => {
    persistTabs(key, tabs);
  }, [key, tabs]);

  // A lista em /tickets e a página inicial compartilham a aba Chamados.
  useEffect(() => {
    if (location.pathname !== '/' && location.pathname !== '/tickets') return;
    setTabs((prev) =>
      prev.map((tab) =>
        tab.path === '/' ? { ...tab, search: location.search } : tab,
      ),
    );
  }, [location.pathname, location.search]);

  const openTab = useCallback(
    (path: string, title: string) => {
      // A aba é identificada pelo pathname (é ele que a barra compara com a rota
      // ativa); a query string só acompanha a navegação, ex.: filtros da busca avançada.
      const tabPath = path.split('?')[0];
      setTabs((prev) => {
        if (prev.some((tab) => tab.path === tabPath)) return prev;
        return [...prev, { id: tabPath, path: tabPath, title }];
      });
      navigate(path);
    },
    [navigate],
  );

  const closeTab = useCallback(
    (path: string) => {
      const index = tabs.findIndex((tab) => tab.path === path);
      // The last remaining tab never closes, so the bar is never empty.
      if (index === -1 || tabs.length === 1) return;
      setTabs(tabs.filter((tab) => tab.path !== path));
      if (location.pathname === path) {
        const neighbor = tabs[index - 1] ?? tabs[index + 1] ?? HOME_TAB;
        navigate({ pathname: neighbor.path, search: neighbor.search });
      }
    },
    [tabs, location.pathname, navigate],
  );

  const closeAllTabs = useCallback(() => {
    setTabs([HOME_TAB]);
    navigate(HOME_TAB.path);
  }, [navigate]);

  return (
    <TabsContext.Provider value={{ tabs, openTab, closeTab, closeAllTabs }}>
      {children}
    </TabsContext.Provider>
  );
}

export function useTabs(): TabsContextValue {
  const ctx = useContext(TabsContext);
  if (!ctx) {
    throw new Error('useTabs must be used within a TabsProvider');
  }
  return ctx;
}

/**
 * Opens `path` as an internal workspace tab when rendered inside a
 * `TabsProvider`, or falls back to a plain SPA navigation otherwise — so
 * components reusing this hook (e.g. `TicketCard`) work unchanged in
 * isolated unit tests that don't mount the full `AppLayout` tree.
 */
export function useOpenInTab(): (path: string, title: string) => void {
  const ctx = useContext(TabsContext);
  const navigate = useNavigate();
  return useCallback(
    (path: string, title: string) => {
      if (ctx) {
        ctx.openTab(path, title);
      } else {
        navigate(path);
      }
    },
    [ctx, navigate],
  );
}
