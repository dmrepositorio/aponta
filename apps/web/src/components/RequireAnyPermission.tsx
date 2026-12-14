import type { ReactNode } from 'react';

export interface RequireAnyPermissionProps {
  /** Qualquer uma destas permissões garante acesso (lógica OR). */
  permissions: string[];
  /** Título da página, usado no cabeçalho dos estados de guarda. */
  title: string;
  children: ReactNode;
}

// Lote 4b (#555) stub — implementação completa em GREEN.
export function RequireAnyPermission({ children }: RequireAnyPermissionProps) {
  return <>{children}</>;
}

export default RequireAnyPermission;
