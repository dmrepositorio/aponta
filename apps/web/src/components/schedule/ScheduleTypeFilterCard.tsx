// Card "Filtrar" da Agenda: Agenda, Férias e Ausências (issue 672).
import type { Dispatch, SetStateAction } from 'react';
import { EzCheck } from '../ds';

type SetFlag = Dispatch<SetStateAction<boolean>>;

export function ScheduleTypeFilterCard({
  showAgenda,
  setShowAgenda,
  showFerias,
  setShowFerias,
  showAusencias,
  setShowAusencias,
}: {
  showAgenda: boolean;
  setShowAgenda: SetFlag;
  showFerias: boolean;
  setShowFerias: SetFlag;
  showAusencias: boolean;
  setShowAusencias: SetFlag;
}) {
  const allTypesChecked = showAgenda && showFerias && showAusencias;
  const someTypesChecked = showAgenda || showFerias || showAusencias;

  return (
    <div className="bg-surface border border-gray-200 rounded-[10px] p-3 shadow-2xs space-y-2.5">
      <div className="pb-2 border-b border-gray-100">
        <EzCheck
          label="Filtrar"
          labelClassName="text-xs font-bold text-gray-800"
          checked={allTypesChecked}
          indeterminate={someTypesChecked && !allTypesChecked}
          onChange={(e) => {
            const checked = e.target.checked;
            setShowAgenda(checked);
            setShowFerias(checked);
            setShowAusencias(checked);
          }}
        />
      </div>

      <div className="space-y-2 text-xs">
        <label className="flex items-center gap-2 cursor-pointer select-none text-gray-700">
          <input
            type="checkbox"
            checked={showAgenda}
            onChange={(e) => setShowAgenda(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-petroleum-500"
          />
          <span className="w-2 h-2 rounded-full bg-petroleum-500 inline-block" />
          <span>Agenda</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none text-gray-700">
          <input
            type="checkbox"
            checked={showFerias}
            onChange={(e) => setShowFerias(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-green-700"
          />
          <span className="w-2 h-2 rounded-full bg-green-700 inline-block" />
          <span>Férias</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none text-gray-700">
          <input
            type="checkbox"
            checked={showAusencias}
            onChange={(e) => setShowAusencias(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-yellow-800"
          />
          <span className="w-2 h-2 rounded-full bg-yellow-800 inline-block" />
          <span>Ausências</span>
        </label>
      </div>
    </div>
  );
}
