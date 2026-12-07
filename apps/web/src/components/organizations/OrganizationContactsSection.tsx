import type {
  FieldErrors,
  UseFormHandleSubmit,
  UseFormRegister,
} from 'react-hook-form';
import { Trash2 } from 'lucide-react';
import { EzButton, EzTextInput } from '../ds';
import type { ContactFormValues } from './organizationFormSchemas';
import type {
  OrganizationDetail,
  PendingConfirm,
  OrganizationMutation,
} from './organizationsPageTypes';

interface OrganizationContactsSectionProps {
  orgDetail: OrganizationDetail;
  registerContact: UseFormRegister<ContactFormValues>;
  handleContactSubmit: UseFormHandleSubmit<ContactFormValues>;
  contactErrors: FieldErrors<ContactFormValues>;
  addContactMutation: OrganizationMutation<ContactFormValues>;
  removeContactMutation: OrganizationMutation<string>;
  setPendingConfirm: (confirm: PendingConfirm) => void;
}

export function OrganizationContactsSection({
  orgDetail,
  registerContact,
  handleContactSubmit,
  contactErrors,
  addContactMutation,
  removeContactMutation,
  setPendingConfirm,
}: OrganizationContactsSectionProps) {
  return (
    <>
      <h4 className="text-sm font-semibold text-gray-900 pt-2">Contatos</h4>
      <ul className="divide-y divide-gray-100 border border-gray-200 rounded-[12px]">
        {(orgDetail.contacts ?? []).map((contact) => (
          <li
            key={contact.id}
            className="flex justify-between items-start px-3 py-2 text-sm"
          >
            <div>
              <div className="text-gray-900">
                {contact.name}
                {contact.type ? ` · ${contact.type}` : ''}
              </div>
              <div className="text-gray-500">
                {[contact.email, contact.phone].filter(Boolean).join(' · ')}
              </div>
            </div>
            <EzButton
              variant="tertiary"
              size="x-small"
              aria-label={`Remover contato ${contact.name}`}
              onClick={() =>
                setPendingConfirm({
                  title: 'Remover contato?',
                  message: `O contato ${contact.name} será removido do cadastro do cliente.`,
                  variant: 'danger',
                  onConfirm: () => removeContactMutation.mutate(contact.id),
                })
              }
              disabled={removeContactMutation.isPending}
              className="text-red-600 hover:text-red-700"
            >
              <Trash2 size={14} />
            </EzButton>
          </li>
        ))}
        {(orgDetail.contacts ?? []).length === 0 && (
          <li className="px-3 py-3 text-sm text-gray-500">
            Nenhum contato cadastrado.
          </li>
        )}
      </ul>
      <form
        onSubmit={handleContactSubmit((values) =>
          addContactMutation.mutate(values),
        )}
        noValidate
        className="grid grid-cols-2 gap-3 p-3 bg-gray-90 rounded-[12px] border border-gray-200"
      >
        <EzTextInput
          id="contact-name"
          label="Nome"
          hasError={!!contactErrors.name}
          message={contactErrors.name?.message}
          {...registerContact('name')}
        />
        <EzTextInput
          id="contact-type"
          label="Tipo de Contato"
          {...registerContact('type')}
        />
        <EzTextInput
          id="contact-email"
          label="E-mail"
          {...registerContact('email')}
        />
        <EzTextInput
          id="contact-phone"
          label="Telefone"
          {...registerContact('phone')}
        />
        <div className="col-span-2 flex justify-end">
          <EzButton
            type="submit"
            size="small"
            disabled={addContactMutation.isPending}
          >
            Adicionar Contato
          </EzButton>
        </div>
      </form>
    </>
  );
}
