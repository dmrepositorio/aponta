/**
 * Catálogo de permissões (DMTE-84, Tarefa 1). Extraído ao vivo da tela real
 * do Tiflux (Configurações > Usuários > Grupos de permissões > detalhe de
 * um grupo), capturada via Playwright e anexada em DMTE-84 — os 5 blocos
 * ("Permissões administrativas/de cliente/de gestão/de relatório/técnicas")
 * e cada checkbox individual replicam exatamente o que existe lá, para que
 * `PermissionGroup.permissions` seja fiel ao Tiflux e não uma aproximação.
 *
 * Guardado como lista plana de chaves (não ~80 colunas booleanas) para que
 * adicionar/remover uma permissão no catálogo nunca exija uma migration.
 */
import { PermissionDefinition } from './permission-definition';
import { ADMINISTRATIVE_PERMISSIONS } from './permission-catalog-administrative';
import { CLIENT_PERMISSIONS } from './permission-catalog-client';
import { MANAGEMENT_PERMISSIONS } from './permission-catalog-management';
import { REPORTING_PERMISSIONS } from './permission-catalog-reporting';
import { TECHNICAL_PERMISSIONS } from './permission-catalog-technical';
import { RBAC_TRACKER_523_PERMISSIONS } from './permission-catalog-rbac-523';

export { PermissionCategory } from './permission-definition';
export type { PermissionDefinition } from './permission-definition';

// A ordem dos blocos é a da tela do Tiflux e a de antes da divisão em arquivos (#629):
// a tela de grupos e PERMISSION_KEYS seguem esta ordem.
export const PERMISSION_CATALOG: PermissionDefinition[] = [
  ...ADMINISTRATIVE_PERMISSIONS,
  ...CLIENT_PERMISSIONS,
  ...MANAGEMENT_PERMISSIONS,
  ...REPORTING_PERMISSIONS,
  ...TECHNICAL_PERMISSIONS,
  ...RBAC_TRACKER_523_PERMISSIONS,
];

export const PERMISSION_KEYS: readonly string[] = PERMISSION_CATALOG.map(
  (p) => p.key,
);

export function isValidPermissionKey(key: string): boolean {
  return PERMISSION_KEYS.includes(key);
}
