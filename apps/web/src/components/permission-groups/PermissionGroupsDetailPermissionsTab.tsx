import { EzButton, EzCheck } from '../ds';

// Aba Permissões do detalhe: as categorias do catálogo com "Selecionar todos" e as caixas de
// cada permissão. A seleção e o diálogo de salvar ficam no detalhe, porque a troca de aba e o
// aviso de alterações não salvas dependem deles (issue 651).

const CATEGORY_LABELS: Record<string, string> = {
  ADMINISTRATIVE: 'Permissões administrativas',
  CLIENT: 'Permissões de cliente',
  MANAGEMENT: 'Permissões de gestão',
  REPORTING: 'Permissões de relatório',
  TECHNICAL: 'Permissões técnicas',
};

export function PermissionGroupsDetailPermissionsTab({
  categories,
  selectedKeys,
  toggleCategory,
  toggleKey,
  permissionsDirty,
  setConfirmingSave,
}: {
  categories: [string, { key: string; label: string }[]][];
  selectedKeys: Set<string>;
  toggleCategory: (keys: string[], checked: boolean) => void;
  toggleKey: (key: string, checked: boolean) => void;
  permissionsDirty: boolean;
  setConfirmingSave: (open: boolean) => void;
}) {
  return (
    <div className="space-y-6">
      {categories.map(([category, entries]) => {
        const categoryKeys = entries.map((e) => e.key);
        const allSelected = categoryKeys.every((key) => selectedKeys.has(key));
        return (
          <div
            key={category}
            className="space-y-2 rounded-[8px] border border-gray-200 p-3"
          >
            <div className="flex items-center justify-between border-b border-gray-100 pb-2">
              <h3 className="text-sm font-semibold text-gray-900">
                {CATEGORY_LABELS[category] ?? category}
              </h3>
              <EzCheck
                id={`pg-select-all-${category}`}
                label={`Selecionar todos (${CATEGORY_LABELS[category] ?? category})`}
                checked={allSelected}
                onChange={(e) => toggleCategory(categoryKeys, e.target.checked)}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {entries.map((entry) => (
                <EzCheck
                  key={entry.key}
                  id={`pg-permission-${entry.key}`}
                  label={entry.label}
                  checked={selectedKeys.has(entry.key)}
                  onChange={(e) => toggleKey(entry.key, e.target.checked)}
                />
              ))}
            </div>
          </div>
        );
      })}

      <div className="flex items-center justify-end gap-3">
        {permissionsDirty && (
          <span className="text-[12px] font-medium text-gray-600">
            Alterações não salvas
          </span>
        )}
        <EzButton
          disabled={!permissionsDirty}
          onClick={() => setConfirmingSave(true)}
        >
          Salvar permissões
        </EzButton>
      </div>
    </div>
  );
}
