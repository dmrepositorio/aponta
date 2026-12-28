import { useNavigate } from 'react-router-dom';
import { LogOut, User } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useEffectivePermissions } from '../../hooks/usePermissions';
import { EzAvatar, EzDropdown } from '../ds';

/**
 * Avatar/name dropdown in the top-right corner, mirroring the Tiflux
 * reference UI: clicking the signed-in user's name opens a small menu
 * with "Minha Conta" and "Sair" (Tema/Ajuda/Status do Tiflux from the
 * reference are out of scope — no equivalent feature exists yet).
 */
export function UserMenu() {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const navigate = useNavigate();
  const { data: me } = useEffectivePermissions();

  if (!user) {
    return null;
  }

  // O e-mail do token aparece enquanto o nome cadastrado carrega ou se a consulta falhar.
  const displayName = me?.name?.trim() || user.email;

  return (
    <EzDropdown
      align="right"
      trigger={
        <span className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[14px] font-medium text-gray-700 hover:bg-gray-80 hover:text-gray-900 transition-colors">
          <EzAvatar name={displayName} size={28} />
          {displayName}
        </span>
      }
      options={[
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
