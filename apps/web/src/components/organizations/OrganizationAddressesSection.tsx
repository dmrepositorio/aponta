import type {
  FieldErrors,
  UseFormHandleSubmit,
  UseFormRegister,
} from 'react-hook-form';
import { Trash2 } from 'lucide-react';
import { EzButton, EzTextInput } from '../ds';
import type { AddressFormValues } from './organizationFormSchemas';
import type {
  OrganizationDetail,
  PendingConfirm,
  OrganizationMutation,
} from './organizationsPageTypes';

interface OrganizationAddressesSectionProps {
  orgDetail: OrganizationDetail;
  registerAddress: UseFormRegister<AddressFormValues>;
  handleAddressSubmit: UseFormHandleSubmit<AddressFormValues>;
  addressErrors: FieldErrors<AddressFormValues>;
  addAddressMutation: OrganizationMutation<AddressFormValues>;
  removeAddressMutation: OrganizationMutation<string>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
}

export function OrganizationAddressesSection({
  orgDetail,
  registerAddress,
  handleAddressSubmit,
  addressErrors,
  addAddressMutation,
  removeAddressMutation,
  setPendingConfirm,
}: OrganizationAddressesSectionProps) {
  return (
    <>
      <h4 className="text-sm font-semibold text-gray-900 pt-2">Endereços</h4>
      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-[12px]">
        {(orgDetail.addresses ?? []).map((addr) => (
          <li
            key={addr.id}
            className="flex justify-between items-start px-3 py-2 text-sm"
          >
            <div>
              <div className="text-gray-900">
                {addr.street || '—'}
                {addr.complement ? `, ${addr.complement}` : ''}
              </div>
              <div className="text-gray-500">
                {[addr.neighborhood, addr.city, addr.state, addr.zipCode]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
            </div>
            <EzButton
              variant="tertiary"
              size="x-small"
              aria-label={`Remover endereço ${addr.street || 'sem logradouro'}`}
              onClick={() =>
                setPendingConfirm({
                  title: 'Remover endereço?',
                  message: `O endereço ${addr.street || 'sem logradouro'} será removido do cadastro do cliente.`,
                  variant: 'danger',
                  onConfirm: () => removeAddressMutation.mutate(addr.id),
                })
              }
              disabled={removeAddressMutation.isPending}
              className="text-red-600 hover:text-red-700"
            >
              <Trash2 size={14} />
            </EzButton>
          </li>
        ))}
        {(orgDetail.addresses ?? []).length === 0 && (
          <li className="px-3 py-3 text-sm text-gray-500">
            Nenhum endereço cadastrado.
          </li>
        )}
      </ul>
      <form
        onSubmit={handleAddressSubmit((values) =>
          addAddressMutation.mutate(values),
        )}
        noValidate
        className="grid grid-cols-2 gap-3 p-3 bg-gray-90 rounded-[12px] border border-gray-200"
      >
        <EzTextInput
          id="addr-zip"
          label="CEP"
          {...registerAddress('zipCode')}
        />
        <EzTextInput
          id="addr-street"
          label="Logradouro"
          {...registerAddress('street')}
        />
        <EzTextInput
          id="addr-neighborhood"
          label="Bairro"
          {...registerAddress('neighborhood')}
        />
        <EzTextInput
          id="addr-city"
          label="Cidade"
          {...registerAddress('city')}
        />
        <EzTextInput
          id="addr-state"
          label="Estado"
          {...registerAddress('state')}
        />
        <EzTextInput
          id="addr-complement"
          label="Complemento"
          {...registerAddress('complement')}
        />
        <div className="col-span-2 flex justify-end">
          <EzButton
            type="submit"
            size="small"
            disabled={addAddressMutation.isPending}
          >
            Adicionar Endereço
          </EzButton>
        </div>
        {addressErrors.street && (
          <p className="col-span-2 text-xs text-red-600">
            {addressErrors.street.message}
          </p>
        )}
      </form>
    </>
  );
}
