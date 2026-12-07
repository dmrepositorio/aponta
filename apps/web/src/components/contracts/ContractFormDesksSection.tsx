import type { Contract, ContractOrganization } from '../../hooks/useContracts';
import { EzCheck } from '../ds';
import { contractLegendClass } from './contractSectionClasses';
import type { ContractFormFields } from './useContractFormFields';

export function ContractFormDesksSection({
  fields,
  contract: c,
  desks,
  pending,
}: {
  fields: ContractFormFields;
  contract?: Contract;
  desks: NonNullable<ContractOrganization['serviceDesks']>;
  pending?: boolean;
}) {
  const { serviceDeskIds, setServiceDeskIds } = fields;
  return (
    <fieldset className="min-w-0">
      <legend className={contractLegendClass}>
        Mesas de serviços cobertas
      </legend>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {serviceDeskIds
          .filter((id) => !desks.some((desk) => desk.id === id))
          .map((id) => (
            <EzCheck
              key={id}
              id={`contract-desk-${id}`}
              label={`Mesa não vinculada à empresa (${
                c?.serviceDesks?.find((desk) => desk.id === id)?.name || id
              }) — remova para regularizar`}
              labelClassName="text-amber-700"
              checked
              onChange={() =>
                setServiceDeskIds(
                  serviceDeskIds.filter((selected) => selected !== id),
                )
              }
              disabled={pending}
            />
          ))}
        {desks.length ? (
          desks.map((desk) => (
            <EzCheck
              key={desk.id}
              id={`contract-desk-${desk.id}`}
              label={desk.name}
              checked={serviceDeskIds.includes(desk.id)}
              onChange={(event) =>
                setServiceDeskIds(
                  event.target.checked
                    ? [...serviceDeskIds, desk.id]
                    : serviceDeskIds.filter((id) => id !== desk.id),
                )
              }
              disabled={pending}
            />
          ))
        ) : (
          <p className="text-sm text-gray-500">
            Selecione uma empresa com mesas explicitamente vinculadas. Sem esse
            vínculo, novos lançamentos ficam bloqueados.
          </p>
        )}
      </div>
    </fieldset>
  );
}
