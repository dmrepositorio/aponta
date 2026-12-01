// Tipos do catálogo em arquivo próprio: os blocos (permission-catalog-*.ts) e o
// permission-catalog.ts importam daqui, sem import circular entre eles.
export enum PermissionCategory {
  ADMINISTRATIVE = 'ADMINISTRATIVE',
  CLIENT = 'CLIENT',
  MANAGEMENT = 'MANAGEMENT',
  REPORTING = 'REPORTING',
  TECHNICAL = 'TECHNICAL',
}

export interface PermissionDefinition {
  key: string;
  category: PermissionCategory;
  label: string;
}
