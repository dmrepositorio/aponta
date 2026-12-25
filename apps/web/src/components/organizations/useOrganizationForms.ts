import { useRef } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  orgFormSchema,
  addressFormSchema,
  contactFormSchema,
  agentGroupFormSchema,
} from './organizationFormSchemas';
import type {
  OrgFormValues,
  AddressFormValues,
  ContactFormValues,
  AgentGroupFormValues,
} from './organizationFormSchemas';

export function useOrganizationForms() {
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<OrgFormValues>({
    resolver: zodResolver(orgFormSchema),
    defaultValues: {
      name: '',
      acronym: '',
      legalName: '',
      documentType: 'CNPJ',
      cnpj: '',
      cpf: '',
      municipalRegistration: '',
      stateRegistration: '',
      workFolder: '',
      notes: '',
      visibleToClients: true,
      quarterlyBilling: false,
    },
  });

  const documentType = watch('documentType');

  const {
    register: registerAddress,
    handleSubmit: handleAddressSubmit,
    reset: resetAddressForm,
    formState: { errors: addressErrors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressFormSchema),
    defaultValues: {
      zipCode: '',
      street: '',
      neighborhood: '',
      city: '',
      state: '',
      complement: '',
    },
  });

  const {
    register: registerContact,
    handleSubmit: handleContactSubmit,
    reset: resetContactForm,
    formState: { errors: contactErrors },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(contactFormSchema),
    defaultValues: { name: '', email: '', phone: '', type: '' },
  });

  const {
    register: registerAgentGroup,
    handleSubmit: handleAgentGroupSubmit,
    reset: resetAgentGroupForm,
    formState: { errors: agentGroupErrors },
  } = useForm<AgentGroupFormValues>({
    resolver: zodResolver(agentGroupFormSchema),
    defaultValues: { name: '' },
  });

  const pendingAddressRef = useRef<AddressFormValues | null>(null);

  return {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    errors,
    documentType,
    registerAddress,
    handleAddressSubmit,
    resetAddressForm,
    addressErrors,
    registerContact,
    handleContactSubmit,
    resetContactForm,
    contactErrors,
    registerAgentGroup,
    handleAgentGroupSubmit,
    resetAgentGroupForm,
    agentGroupErrors,
    pendingAddressRef,
  };
}
