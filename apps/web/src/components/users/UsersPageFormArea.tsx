import { Dispatch, SetStateAction } from 'react';
import { EzEmptyCard, EzSpinner } from '../ds';
import { UserForm } from './UserForm';
import { useUser } from '../../hooks/useUsers';

// Modo Formulário da tela de usuários: o usuário aberto (carregado por id) ou o cadastro novo.
// O modo e o usuário aberto continuam na página, que decide quando esta parte é montada
// (issue 653, divisão da UsersPage sem mudar comportamento).

function UserDetail({ userId }: { userId: string }) {
  const { data: user, isError } = useUser(userId);
  if (isError) return <EzEmptyCard title="Erro ao carregar usuário." />;
  if (!user) return <EzSpinner label="Carregando usuário…" />;
  return <UserForm key={user.id} user={user} />;
}

interface UsersPageFormAreaProps {
  selectedUserId: string | null;
  setSelectedUserId: Dispatch<SetStateAction<string | null>>;
}

export function UsersPageFormArea({
  selectedUserId,
  setSelectedUserId,
}: UsersPageFormAreaProps) {
  return (
    <div className="p-4 md:p-6">
      {selectedUserId ? (
        <UserDetail key={selectedUserId} userId={selectedUserId} />
      ) : (
        <UserForm
          key="new"
          onCreated={(created) => setSelectedUserId(created.id)}
        />
      )}
    </div>
  );
}
