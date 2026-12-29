// Card "Atendentes" da Agenda: todos ou alguns, e o filtro por atendente do ADMIN (issue 672).
import type { Dispatch, SetStateAction } from 'react';
import { EzCheck, EzSelect } from '../ds';

export function ScheduleAttendantsCard({
  selectAllAttendants,
  setSelectAllAttendants,
  selectedAttendantIds,
  setSelectedAttendantIds,
  attendantsList,
  isAdmin,
  filterUserId,
  setFilterUserId,
  agentSelectOptions,
  attendantColorMap,
}: {
  selectAllAttendants: boolean;
  setSelectAllAttendants: Dispatch<SetStateAction<boolean>>;
  selectedAttendantIds: Set<string>;
  setSelectedAttendantIds: Dispatch<SetStateAction<Set<string>>>;
  attendantsList: { id: string; name: string; email: string }[];
  isAdmin: boolean;
  filterUserId: string;
  setFilterUserId: Dispatch<SetStateAction<string>>;
  agentSelectOptions: { id: string; name: string }[];
  attendantColorMap: Map<string, string>;
}) {
  const toggleAllAttendants = () => {
    if (selectAllAttendants) {
      setSelectedAttendantIds(new Set());
      setSelectAllAttendants(false);
    } else {
      setSelectedAttendantIds(new Set(attendantsList.map((a) => a.id)));
      setSelectAllAttendants(true);
    }
  };

  const toggleAttendant = (id: string) => {
    if (selectAllAttendants) {
      const updated = new Set(attendantsList.map((a) => a.id));
      updated.delete(id);
      setSelectedAttendantIds(updated);
      setSelectAllAttendants(false);
    } else {
      const updated = new Set(selectedAttendantIds);
      if (updated.has(id)) {
        updated.delete(id);
      } else {
        updated.add(id);
      }
      setSelectedAttendantIds(updated);
      setSelectAllAttendants(
        updated.size === attendantsList.length && attendantsList.length > 0,
      );
    }
  };

  return (
    <div className="bg-surface border border-gray-200 rounded-[10px] p-3 shadow-2xs space-y-2">
      <div className="flex items-center justify-between pb-2 border-b border-gray-100">
        <EzCheck
          label="Atendentes"
          labelClassName="text-xs font-bold text-gray-800"
          checked={selectAllAttendants}
          indeterminate={!selectAllAttendants && selectedAttendantIds.size > 0}
          onChange={toggleAllAttendants}
        />
      </div>

      {/* Filtro por atendente (só ADMIN): a API restringe a consulta ao atendente escolhido */}
      {isAdmin && (
        <div className="pt-1">
          <EzSelect
            variant="compact"
            label="Atendente"
            value={filterUserId}
            onChange={(e) => setFilterUserId(e.target.value)}
          >
            <option value="">Todos</option>
            {agentSelectOptions.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </EzSelect>
        </div>
      )}

      <div className="space-y-1.5 pt-1 max-h-[260px] overflow-y-auto text-xs">
        {attendantsList.length === 0 ? (
          <div className="text-[11px] text-gray-400 italic py-1">
            Nenhum atendente
          </div>
        ) : (
          attendantsList.map((att) => {
            const isChecked =
              selectAllAttendants || selectedAttendantIds.has(att.id);
            const color =
              attendantColorMap.get(att.id) || 'var(--color-brand-600)';

            return (
              <div
                key={att.id}
                className="flex items-center justify-between py-1 px-0.5 hover:bg-gray-50 rounded"
              >
                <label className="flex items-center gap-2 cursor-pointer select-none text-gray-700 truncate flex-1">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleAttendant(att.id)}
                    className="w-3.5 h-3.5 rounded accent-brand-600"
                  />
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="truncate text-xs font-medium">
                    {att.name}
                  </span>
                </label>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
