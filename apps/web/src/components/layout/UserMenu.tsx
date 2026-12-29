import { useNavigate } from 'react-router-dom';
import { Check, LogOut, Monitor, Moon, Sun, User } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useThemeStore } from '../../stores/themeStore';
import { ThemePreference } from '../../lib/theme';
import { EzAvatar, EzDropdown } from '../ds';

/**
 * Avatar/email dropdown in the top-right corner, mirroring the Tiflux
 * reference UI: clicking the signed-in user's name opens a small menu
 * with "Minha Conta" and "Sair" (Tema/Ajuda/Status do Tiflux from the
 * reference are out of scope — no equivalent feature exists yet).
 * #721: também troca o tema (Claro, Escuro, Sistema); vale para todos os perfis.
 */
const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: typeof Sun;
}[] = [
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema escuro', icon: Moon },
  { value: 'system', label: 'Tema do sistema', icon: Monitor },
];

export function UserMenu() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const themePreference = useThemeStore((state) => state.preference);
  const setThemePreference = useThemeStore((state) => state.setPreference);

  if (!user) {
    return null;
  }

  return (
    <EzDropdown
      align="right"
      trigger={
        <span className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[14px] font-medium text-gray-700 hover:bg-gray-80 hover:text-gray-900 transition-colors">
          <EzAvatar name={user.email} size={28} />
          {user.email}
        </span>
      }
      options={[
        ...THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
          const selected = themePreference === value;
          return {
            label: selected ? (
              <>
                {label}
                <span className="sr-only"> (selecionado)</span>
              </>
            ) : (
              label
            ),
            icon: selected ? (
              <Check className="w-4 h-4" />
            ) : (
              <Icon className="w-4 h-4" />
            ),
            onClick: () => void setThemePreference(value),
          };
        }),
        {
          label: 'Minha Conta',
          icon: <User className="w-4 h-4" />,
          onClick: () => navigate('/my-account'),
        },
        {
          label: 'Sair',
          icon: <LogOut className="w-4 h-4" />,
          onClick: logout,
        },
      ]}
    />
  );
}

export default UserMenu;
