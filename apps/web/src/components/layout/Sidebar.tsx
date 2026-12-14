import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../stores/authStore';
import { useOpenInTab } from '../../contexts/TabsContext';
import {
  useCanReleaseWorklogs,
  useEffectivePermissions,
} from '../../hooks/usePermissions';
import { EzSidebarNavigator, EzSidebarButton, EzButton } from '../ds';
import {
  Plus,
  LayoutDashboard,
  Ticket,
  MessageSquare,
  Users,
  Box,
  FileSignature,
  BarChart3,
  CalendarDays,
  BadgeCheck,
  BookOpen,
  Key,
  ShieldCheck,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';

// Master order fixed by Issue #48. RBAC only ever hides items — it never
// changes this relative order. Items not yet implemented (Chats #45, Agenda
// #46) are kept in their fixed position but rendered disabled with an "Em
// breve" badge, so the final order is already correct once they ship.
export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: <LayoutDashboard /> },
  { to: '/', label: 'Tickets', icon: <Ticket /> },
  { to: '/chats', label: 'Chats', icon: <MessageSquare />, disabled: true },
  {
    to: '/organizations',
    label: 'Clientes',
    icon: <Users />,
    // Lote 4b (#555): permissão que habilita este item quando rbac-permission-only está ligado.
    permissions: ['MANAGE_CLIENTS_AND_RESOURCE_GROUPS'],
  },
  {
    to: '/service-desks',
    label: 'Mesa',
    icon: <Box />,
    permissions: ['MANAGE_SERVICE_DESKS'],
  },
  {
    to: '/contracts',
    label: 'Contratos',
    icon: <FileSignature />,
    permissions: ['VIEW_CONTRACTS_ADMIN', 'VIEW_CONTRACTS_CLIENT'],
  },
  {
    to: '/reports',
    label: 'Relatórios',
    icon: <BarChart3 />,
    permissions: [
      'VIEW_AGENT_REPORTS',
      'VIEW_CLIENT_CONSUMPTION_STATEMENT_REPORT',
      'VIEW_ADMIN_REPORTS',
    ],
  },
  { to: '/schedule', label: 'Agenda', icon: <CalendarDays /> },
  // DMTE-462 T5: aparece só para quem tem uma permissão de liberar apontamento (sem desvio por role).
  {
    to: '/releases',
    label: 'Liberações',
    icon: <BadgeCheck />,
    byPermission: true,
  },
  { to: '/knowledge', label: 'Conhecimentos', icon: <BookOpen /> },
  {
    to: '/vault',
    label: 'Cofre de Senhas',
    icon: <Key />,
    permissions: ['VIEW_PASSWORD_VAULT'],
  },
  // Submenu item of "Cofre de Senhas" (DMTE-80): sensitive access log over
  // every reveal/copy, so it is ADMIN-only — never added to the other
  // roles' ROLE_VISIBILITY lists below, unlike its parent.
  {
    to: '/vault/audit',
    label: 'Auditoria',
    icon: <ShieldCheck />,
    submenu: true,
    permissions: ['VIEW_PASSWORD_VAULT_AUDIT'],
  },
  { to: '/settings', label: 'Configurações', icon: <Settings /> },
];

// Per-role visibility, expressed as the label allow-list. Order is never
// touched here — it always comes from NAV_ITEMS above.
const ROLE_VISIBILITY: Record<string, string[]> = {
  ADMIN: NAV_ITEMS.map((i) => i.label),
  AGENT_MASTER: [
    'Dashboard',
    'Tickets',
    'Chats',
    'Contratos',
    'Relatórios',
    'Agenda',
    'Conhecimentos',
    'Cofre de Senhas',
    'Configurações',
  ],
  AGENT: [
    'Dashboard',
    'Tickets',
    'Chats',
    'Contratos',
    'Relatórios',
    'Agenda',
    'Conhecimentos',
    'Cofre de Senhas',
    'Configurações',
  ],
  CLIENT_MASTER: [
    'Tickets',
    'Contratos',
    'Relatórios',
    'Agenda',
    'Conhecimentos',
    'Configurações',
  ],
  CLIENT: ['Tickets', 'Conhecimentos', 'Configurações'],
};

const DEFAULT_VISIBILITY = ['Tickets', 'Conhecimentos', 'Configurações'];

interface SidebarProps {
  /** Dentro do menu retrátil do celular: sempre expandido e sem o botão de recolher. */
  inDrawer?: boolean;
  /** Chamado depois de escolher um destino, para o menu retrátil se fechar. */
  onNavigate?: () => void;
}

export function Sidebar({ inDrawer = false, onNavigate }: SidebarProps = {}) {
  const user = useAuthStore((state) => state.user);
  const location = useLocation();
  const navigate = useNavigate();
  const openInTab = useOpenInTab();
  const [collapsedState, setCollapsedState] = useState(false);
  const collapsed = inDrawer ? false : collapsedState;
  const go = (to: string) => {
    navigate(to);
    onNavigate?.();
  };

  // Toda opção abre a própria aba ou foca a que já está aberta; "Tickets" reabre se foi
  // fechada (DMTE-457, DMTE-501).
  const goToItem = (to: string, label: string) => {
    openInTab(to, label);
    onNavigate?.();
  };

  const allowList = user?.role
    ? (ROLE_VISIBILITY[user.role] ?? DEFAULT_VISIBILITY)
    : DEFAULT_VISIBILITY;

  const canRelease = useCanReleaseWorklogs();
  const { data: perms } = useEffectivePermissions();

  const filteredItems = NAV_ITEMS.filter((item) => {
    if (item.byPermission) return canRelease;
    // Lote 4b (#555): com flag ligada, itens com `permissions` são filtrados por
    // permissão (OR); sem o campo, o item sempre aparece.
    if (perms?.isRbacPermissionOnly && item.permissions) {
      return item.permissions.some((p) => perms.permissions.includes(p));
    }
    return allowList.includes(item.label);
  });

  return (
    <EzSidebarNavigator collapsed={collapsed}>
      {/* Brand & Action Button Header */}
      <div className="flex flex-col gap-3 p-2 mb-2">
        <div className="flex items-center justify-between px-2 py-1">
          {!collapsed && (
            <span className="text-xl font-bold text-gray-900 tracking-tight">
              Aponta
            </span>
          )}
          {collapsed && (
            <div className="w-full flex justify-center text-brand-600 font-bold text-lg">
              A
            </div>
          )}
        </div>

        <EzButton
          size={collapsed ? 'small' : 'medium'}
          className="w-full"
          leftIcon={Plus}
          onClick={() => go('/tickets/new')}
          label={collapsed ? undefined : 'Novo Ticket'}
          aria-label="Novo Ticket"
          title="Novo Ticket"
        />
      </div>

      {/* Navigation Links */}
      {filteredItems.map((item) => {
        // Strict exact match for root '/' and for '/vault' specifically, so
        // neither stays highlighted forever (root) nor steals the highlight
        // from its own "Auditoria" submenu item on '/vault/audit'.
        const isActive =
          item.to === '/' || item.to === '/vault'
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);

        return (
          <EzSidebarButton
            key={item.to}
            label={item.label}
            icon={item.icon}
            collapsed={collapsed}
            active={isActive}
            disabled={item.disabled}
            onClick={() => goToItem(item.to, item.label)}
            className={item.submenu && !collapsed ? 'pl-8' : undefined}
          />
        );
      })}

      <div className="flex-1" />

      {/* Footer / Toggle — fixed, outside the scroll flow of the items above; não existe no menu retrátil */}
      {!inDrawer && (
        <div className="mt-auto pt-2 pb-1 border-t border-gray-100">
          <EzSidebarButton
            label={collapsed ? 'Expandir' : 'Esconder'}
            icon={collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            collapsed={collapsed}
            onClick={() => setCollapsedState(!collapsedState)}
            className="text-gray-500 hover:text-gray-900"
          />
        </div>
      )}
    </EzSidebarNavigator>
  );
}

export default Sidebar;
