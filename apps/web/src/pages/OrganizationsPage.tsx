import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import { useState, useMemo, useRef, useEffect } from 'react';
import { Search, Plus, RefreshCw, FilePlus } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  EzAlert,
  EzButton,
  EzCheck,
  EzComboBox,
  EzDialog,
  EzDynamicFilter,
  EzEmptyCard,
  EzEntityGrid,
  EzEntityToolbar,
  EzEntityScreenConfigModal,
  EzFilterDrawer,
  EzModal,
  EzPageHeader,
  EzPageLayout,
  EzSpinner,
  EzTabs,
  EzTextArea,
  EzTextInput,
} from '../components/ds';
import { EzEmptyCard as EzErrorCard } from '../components/ds/EzEmptyCard';
import { applyDynamicFilters } from '../components/ds/EzDynamicFilter';
import type { EzDynamicFilterRule } from '../components/ds/EzDynamicFilter';
import { ActiveTag } from '../components/ActiveTag';
import {
  OrganizationDeleteDialog,
  type OrganizationDeleteResult,
} from '../components/organizations/OrganizationDeleteDialog';
import { formatCnpj, formatCpf } from '../lib/documents';
import { useUserScreenConfig } from '../hooks/useUserScreenConfig';
import {
  InlineCellContext,
  OrgInlineEdit,
} from '../components/organizations/OrgInlineEdit';
import type { InlineCellState } from '../components/organizations/OrgInlineEdit';
import { OrganizationDetailSummary } from '../components/organizations/OrganizationDetailSummary';
import { OrganizationGeneralForm } from '../components/organizations/OrganizationGeneralForm';
import { OrganizationProfileSection } from '../components/organizations/OrganizationProfileSection';
import { OrganizationAddressesSection } from '../components/organizations/OrganizationAddressesSection';
import { OrganizationContactsSection } from '../components/organizations/OrganizationContactsSection';
import { OrganizationUsersTab } from '../components/organizations/OrganizationUsersTab';
import { OrganizationDesksSection } from '../components/organizations/OrganizationDesksSection';
import { OrganizationAgentGroupsSection } from '../components/organizations/OrganizationAgentGroupsSection';
import { OrganizationBillingTab } from '../components/organizations/OrganizationBillingTab';
import { ORG_FILTER_FIELDS } from '../components/organizations/organizationFilterFields';
import {
  orgFormSchema,
  addressFormSchema,
  contactFormSchema,
  agentGroupFormSchema,
} from '../components/organizations/organizationFormSchemas';
import type {
  OrgFormValues,
  AddressFormValues,
  ContactFormValues,
  AgentGroupFormValues,
} from '../components/organizations/organizationFormSchemas';
import {
  apiErrorMessage,
  duplicateDocumentMessage,
} from '../components/organizations/organizationsPageErrors';
import type {
  OrganizationDetail,
  Organization,
  OrganizationUser,
  OrganizationDetailTab,
  CnpjLookupResult,
  GeneralDraft,
  PendingConfirm,
  ServiceDeskRef,
  OrganizationProfileDraft,
  OrganizationBillingDraft,
} from '../components/organizations/organizationsPageTypes';

export function OrganizationsPage() {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const isAdmin = user?.role === 'ADMIN';

  // Tiflux-parity (#57): padrão Sankhya de alternância Modo Lista / Modo
  // Formulário (EzEntityToolbar), substituindo o antigo modal único.
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [detailOrgId, setDetailOrgId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<OrganizationDetailTab>('general');
  const [cnpjLookupError, setCnpjLookupError] = useState<string | null>(null);
  // ORG-01/ORG-03 (#463): confirmação compartilhada (inativar cliente e remover endereço, contato ou grupo).
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(
    null,
  );
  // ORG-04 (#463): Razão Social e Nome Fantasia editam um rascunho local; só o botão Salvar envia o PATCH.
  const [generalDraft, setGeneralDraft] = useState<GeneralDraft | null>(null);
  const [generalErrors, setGeneralErrors] = useState<
    Partial<Record<keyof GeneralDraft, string>>
  >({});
  const [generalSaveError, setGeneralSaveError] = useState<string | null>(null);
  const [profileDraft, setProfileDraft] =
    useState<OrganizationProfileDraft | null>(null);
  const [billingDraft, setBillingDraft] =
    useState<OrganizationBillingDraft | null>(null);
  const [linkDeskId, setLinkDeskId] = useState<string>('');
  const [newGroupMemberIds, setNewGroupMemberIds] = useState<
    (string | number)[]
  >([]);
  // ORG-08 (#470): busca client-side por nome ou e-mail na aba Usuários.
  const [userSearch, setUserSearch] = useState('');

  // Sankhya Parity (br.com.sankhya.core.cad.parceiros): toolbar, drawer, personalização por usuário
  const {
    config: screenConfig,
    setColumnVisibility,
    setColumnOrder,
    setDensity,
    setFormLayout,
    saveFilter,
    deleteFilter,
    restoreDefaults,
  } = useUserScreenConfig('organizations', {
    grid: {
      columnVisibility: {
        legalName: true,
        document: true,
        stateRegistration: false,
        municipalRegistration: false,
        workFolder: false,
        serviceType: false,
        healthStatus: false,
      },
      density: 'compact',
    },
    form: {
      layout: 'CASCADE',
    },
    viewMode: 'GRID',
  });

  const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
  const [activeSavedFilterId, setActiveSavedFilterId] = useState<string | null>(
    null,
  );
  const [filterSearch, setFilterSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<
    'ALL' | 'ACTIVE' | 'INACTIVE'
  >('ALL');
  const [filterDocType, setFilterDocType] = useState<'ALL' | 'CNPJ' | 'CPF'>(
    'ALL',
  );
  const [dynamicRules, setDynamicRules] = useState<EzDynamicFilterRule[]>([]);
  const [isScreenConfigModalOpen, setIsScreenConfigModalOpen] = useState(false);
  const [screenConfigInitialTab, setScreenConfigInitialTab] = useState<
    'grid' | 'form'
  >('grid');
  const [selectedOrgs, setSelectedOrgs] = useState<Organization[]>([]);
  const [deleteTargets, setDeleteTargets] = useState<Organization[] | null>(
    null,
  );
  // A grade guarda a seleção por posição da linha; sem falha, remontá-la limpa a seleção das linhas que saíram da lista.
  const [gridKey, setGridKey] = useState(0);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [inlineCells, setInlineCells] = useState<InlineCellState>({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [duplicateDocument, setDuplicateDocument] = useState<string | null>(
    null,
  );
  const duplicateTitle = `${duplicateDocument?.includes('CPF') ? 'CPF' : 'CNPJ'} já cadastrado`;
  const [focusedIndex, setFocusedIndex] = useState(0);

  // Modal para cadastro automático via CNPJ (Sankhya / Receita Federal)
  const [isCnpjModalOpen, setIsCnpjModalOpen] = useState(false);
  const [cnpjModalInput, setCnpjModalInput] = useState('');
  const [cnpjModalError, setCnpjModalError] = useState<string | null>(null);
  const [isLookingUpCnpjModal, setIsLookingUpCnpjModal] = useState(false);
  // CNPJ e Razão Social são dados oficiais da Receita Federal: padrão Sankhya trava
  // esses campos após a busca, exigindo "Editar manualmente" para sobrescrevê-los.
  const [isCnpjDataLocked, setIsCnpjDataLocked] = useState(false);

  const {
    data: orgs,
    isLoading: isLoadingOrgs,
    isError: isErrorOrgs,
    refetch: refetchOrgs,
  } = useQuery({
    queryKey: ['organizations'],
    queryFn: async () => {
      const { data } = await api.get<Organization[]>('/organizations');
      return data;
    },
    enabled: isAdmin,
  });

  const { data: usersList, isLoading: isLoadingUsers } = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      const { data } = await api.get<OrganizationUser[]>('/users');
      return data;
    },
    enabled: isAdmin,
  });

  const { data: serviceDesks } = useQuery({
    queryKey: ['service-desks', 'all-for-org-link'],
    queryFn: async () => {
      const { data } = await api.get<ServiceDeskRef[]>('/service-desks');
      return data;
    },
    enabled: isAdmin && mode === 'form' && !!detailOrgId,
  });

  const { data: orgDetail, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['organizations', detailOrgId],
    queryFn: async () => {
      const { data } = await api.get<OrganizationDetail>(
        `/organizations/${detailOrgId}`,
      );
      return data;
    },
    enabled: isAdmin && !!detailOrgId,
  });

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

  const createMutation = useMutation({
    mutationFn: async (values: OrgFormValues) => {
      const payload = {
        ...values,
        // DMTE-554: documento em branco não vai à API; '' colide na coluna única com outro cliente sem documento.
        cnpj: values.cnpj || undefined,
        cpf: values.cpf || undefined,
        billingDueDay: values.billingDueDay
          ? parseInt(values.billingDueDay, 10)
          : undefined,
      };
      const { data } = await api.post<Organization>('/organizations', payload);
      const pendingAddress = pendingAddressRef.current;
      pendingAddressRef.current = null;
      if (pendingAddress && (pendingAddress.zipCode || pendingAddress.street)) {
        try {
          await api.post(`/organizations/${data.id}/addresses`, pendingAddress);
        } catch {
          // endereço é complementar: não bloqueia o cadastro
        }
      }
      return data;
    },
    onMutate: () => setCreateError(null),
    onSuccess: (data) => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      reset();
      setMode('list');
      openDetail(data.id);
    },
    onError: (err) => {
      const duplicate = duplicateDocumentMessage(err);
      if (duplicate) setDuplicateDocument(duplicate);
      else
        setCreateError(
          apiErrorMessage(
            err,
            'Não foi possível cadastrar o cliente. Tente novamente.',
          ),
        );
    },
  });

  const updateOrgMutation = useMutation({
    mutationFn: async (values: Partial<Organization>) => {
      const { data } = await api.patch<Organization>(
        `/organizations/${detailOrgId}`,
        values,
      );
      return data;
    },
    onMutate: () => setInlineError(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: (err) =>
      setInlineError(
        apiErrorMessage(err, 'Não foi possível salvar a alteração.'),
      ),
  });

  // ORG-02 (#463): mutações do detalhe do cliente mostram a mensagem da API no alerta da página.
  const showOperationError = (err: unknown) =>
    setInlineError(
      apiErrorMessage(
        err,
        'Não foi possível concluir a operação. Tente novamente.',
      ),
    );

  const saveGeneralMutation = useMutation({
    mutationFn: async (values: Partial<GeneralDraft>) => {
      const { data } = await api.patch<Organization>(
        `/organizations/${detailOrgId}`,
        values,
      );
      return data;
    },
    onMutate: () => setGeneralSaveError(null),
    onSuccess: (_data, values) => {
      // O rascunho segue o que foi salvo (sem espaços nas pontas) e o cache já reflete o cadastro antes da releitura.
      setGeneralDraft((prev) => (prev ? { ...prev, ...values } : prev));
      queryClient.setQueryData<OrganizationDetail>(
        ['organizations', detailOrgId],
        (old) => (old ? { ...old, ...values } : old),
      );
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: (err) =>
      setGeneralSaveError(
        apiErrorMessage(
          err,
          'Não foi possível salvar as alterações. Tente novamente.',
        ),
      ),
  });

  const attachUserMutation = useMutation({
    mutationFn: async ({
      userId,
      orgId,
    }: {
      userId: string;
      orgId: string | null;
    }) => {
      await api.patch(`/users/${userId}`, { organizationId: orgId });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  const cnpjLookupMutation = useMutation({
    mutationFn: async (cnpj: string) => {
      const { data } = await api.get<CnpjLookupResult>(
        '/organizations/cnpj-lookup',
        { params: { cnpj } },
      );
      return data;
    },
    onSuccess: (data) => {
      setCnpjLookupError(null);
      setValue('documentType', 'CNPJ');
      setValue('cnpj', data.cnpj);
      setValue('legalName', data.legalName);
      if (data.tradeName) setValue('name', data.tradeName);
      setIsCnpjDataLocked(true);
    },
    onError: () => {
      setCnpjLookupError(
        'CNPJ não encontrado ou inválido. Verifique e tente novamente.',
      );
    },
  });

  const markInlineCells = (
    id: string,
    data: Partial<Organization>,
    state: 'saving' | 'error' | null,
  ) =>
    setInlineCells((prev) => {
      const next = { ...prev };
      for (const field of Object.keys(data)) {
        if (state) next[`${id}:${field}`] = state;
        else delete next[`${id}:${field}`];
      }
      return next;
    });

  const inlinePatchMutation = useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: Partial<Organization>;
    }) => {
      const res = await api.patch<Organization>(`/organizations/${id}`, data);
      return res.data;
    },
    onMutate: ({ id, data }) => {
      setInlineError(null);
      markInlineCells(id, data, 'saving');
    },
    onSuccess: (_data, { id, data }) => {
      markInlineCells(id, data, null);
      void queryClient.invalidateQueries({ queryKey: ['organizations'] });
      if (detailOrgId) {
        void queryClient.invalidateQueries({
          queryKey: ['organizations', detailOrgId],
        });
      }
    },
    onError: (err, { id, data }) => {
      markInlineCells(id, data, 'error');
      const duplicate = duplicateDocumentMessage(err);
      if (duplicate) {
        setDuplicateDocument(duplicate);
        return;
      }
      const message = (err as { response?: { data?: { message?: string } } })
        .response?.data?.message;
      setInlineError(message ?? 'Não foi possível salvar a alteração.');
    },
  });

  const handleCnpjModalSubmit = async () => {
    const rawDigits = cnpjModalInput.replace(/\D/g, '');
    if (rawDigits.length !== 14) {
      setCnpjModalError('CNPJ deve conter 14 dígitos.');
      return;
    }
    setIsLookingUpCnpjModal(true);
    setCnpjModalError(null);
    try {
      const { data } = await api.get<CnpjLookupResult>(
        '/organizations/cnpj-lookup',
        {
          params: { cnpj: rawDigits },
        },
      );
      reset();
      setValue('documentType', 'CNPJ');
      setValue('cnpj', data.cnpj);
      setValue('legalName', data.legalName);
      setValue('name', data.tradeName || data.legalName);
      if (data.address) {
        pendingAddressRef.current = {
          zipCode: data.address.zipCode ?? '',
          street: data.address.street ?? '',
          neighborhood: data.address.neighborhood ?? '',
          city: data.address.city ?? '',
          state: data.address.state ?? '',
          complement: data.address.complement ?? '',
        };
        resetAddressForm({
          zipCode: data.address.zipCode ?? '',
          street: data.address.street ?? '',
          neighborhood: data.address.neighborhood ?? '',
          city: data.address.city ?? '',
          state: data.address.state ?? '',
          complement: data.address.complement ?? '',
        });
      }
      setIsCnpjModalOpen(false);
      setDetailOrgId(null);
      setIsCnpjDataLocked(true);
      setMode('form');
    } catch (err) {
      const status = (err as { response?: { status?: number } }).response
        ?.status;
      setCnpjModalError(
        status === 404 || status === 400
          ? 'CNPJ não encontrado ou inválido na Receita Federal.'
          : 'Não foi possível consultar a Receita Federal agora. Tente novamente em instantes.',
      );
    } finally {
      setIsLookingUpCnpjModal(false);
    }
  };

  const addAddressMutation = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      const { data } = await api.post(
        `/organizations/${detailOrgId}/addresses`,
        values,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      resetAddressForm();
    },
    onError: showOperationError,
  });

  const removeAddressMutation = useMutation({
    mutationFn: async (addressId: string) => {
      await api.delete(`/organizations/${detailOrgId}/addresses/${addressId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  const addContactMutation = useMutation({
    mutationFn: async (values: ContactFormValues) => {
      const { data } = await api.post(
        `/organizations/${detailOrgId}/contacts`,
        values,
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      resetContactForm();
    },
    onError: showOperationError,
  });

  const removeContactMutation = useMutation({
    mutationFn: async (contactId: string) => {
      await api.delete(`/organizations/${detailOrgId}/contacts/${contactId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  // Tiflux-parity (#57): aba "Mesas e grupos" — Mesa<->Cliente N:N.
  const linkDeskMutation = useMutation({
    mutationFn: async (deskId: string) => {
      await api.post(`/organizations/${detailOrgId}/service-desks/${deskId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      setLinkDeskId('');
    },
    onError: showOperationError,
  });

  const unlinkDeskMutation = useMutation({
    mutationFn: async (deskId: string) => {
      await api.delete(`/organizations/${detailOrgId}/service-desks/${deskId}`);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  // Tiflux-parity (#57): Grupo de Atendentes — entidade por cliente.
  const createAgentGroupMutation = useMutation({
    mutationFn: async (values: AgentGroupFormValues) => {
      const { data } = await api.post(
        `/organizations/${detailOrgId}/agent-groups`,
        {
          ...values,
          memberIds: newGroupMemberIds,
        },
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
      resetAgentGroupForm();
      setNewGroupMemberIds([]);
    },
    onError: showOperationError,
  });

  const removeAgentGroupMutation = useMutation({
    mutationFn: async (agentGroupId: string) => {
      await api.delete(
        `/organizations/${detailOrgId}/agent-groups/${agentGroupId}`,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['organizations', detailOrgId],
      });
    },
    onError: showOperationError,
  });

  const openDetail = (orgId: string) => {
    const idx = filteredOrgs.findIndex((o) => o.id === orgId);
    if (idx !== -1) {
      setFocusedIndex(idx);
      setSelectedOrgs([filteredOrgs[idx]]);
    }
    setDetailTab('general');
    setDetailOrgId(orgId);
    setProfileDraft(null);
    setGeneralDraft(null);
    setGeneralErrors({});
    setGeneralSaveError(null);
    saveGeneralMutation.reset();
    setBillingDraft(null);
    setMode('form');
  };

  const backToList = () => {
    setMode('list');
    setDetailOrgId(null);
  };

  if (orgDetail && profileDraft === null) {
    setProfileDraft({
      serviceType: orgDetail.serviceType ?? '',
      healthStatus: orgDetail.healthStatus ?? '',
    });
  }

  if (orgDetail && generalDraft === null) {
    setGeneralDraft({
      legalName: orgDetail.legalName ?? '',
      name: orgDetail.name ?? '',
    });
  }
  const generalDirty =
    !!orgDetail &&
    !!generalDraft &&
    (generalDraft.legalName !== (orgDetail.legalName ?? '') ||
      generalDraft.name !== (orgDetail.name ?? ''));

  const saveGeneral = () => {
    if (!orgDetail || !generalDraft) return;
    const changes: Partial<GeneralDraft> = {};
    const errors: Partial<Record<keyof GeneralDraft, string>> = {};
    const fields: [keyof GeneralDraft, string, string][] = [
      ['legalName', orgDetail.legalName ?? '', 'Informe a Razão Social.'],
      ['name', orgDetail.name ?? '', 'Informe o Nome Fantasia.'],
    ];
    for (const [field, saved, emptyMessage] of fields) {
      if (generalDraft[field] === saved) continue;
      const value = generalDraft[field].trim();
      if (!value) errors[field] = emptyMessage;
      else if (value !== saved) changes[field] = value;
    }
    setGeneralErrors(errors);
    if (Object.keys(errors).length > 0) return;
    if (Object.keys(changes).length === 0) {
      setGeneralDraft({
        legalName: orgDetail.legalName ?? '',
        name: orgDetail.name ?? '',
      });
      return;
    }
    saveGeneralMutation.mutate(changes);
  };

  const linkedDeskIds = new Set(
    (orgDetail?.serviceDesks ?? []).map((d) => d.id),
  );
  const availableDesksToLink = (serviceDesks ?? []).filter(
    (d) => !linkedDeskIds.has(d.id),
  );

  const userOptions = (usersList ?? []).map((u) => ({
    label: `${u.name} (${u.email})`,
    value: u.id,
  }));

  const orgColumns = useMemo<ColumnDef<Organization>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Nome',
        size: 165,
        meta: { truncate: true },
        cell: ({ row }) => (
          <button
            type="button"
            aria-label={`Abrir cadastro de ${row.original.name}`}
            onClick={() => openDetail(row.original.id)}
            className="block max-w-full truncate text-left text-xs font-medium text-brand-700 hover:underline cursor-pointer"
          >
            {row.original.name}
          </button>
        ),
      },
      {
        accessorKey: 'legalName',
        header: 'Razão Social',
        size: 240,
        meta: { truncate: true, hideBelowSm: true },
        cell: ({ row }) => (
          <OrgInlineEdit
            orgId={row.original.id}
            field="legalName"
            value={row.original.legalName || ''}
            placeholder="Razão Social"
            className="max-w-full text-xs text-gray-900 [&>span]:truncate"
            onChange={(val) => {
              if (val !== (row.original.legalName || '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: { legalName: val.trim() },
                });
              }
            }}
          />
        ),
      },
      {
        id: 'document',
        header: 'CPF / CNPJ',
        size: 180,
        meta: { hideBelowSm: true },
        cell: ({ row }) => {
          const isCpf = row.original.documentType === 'CPF';
          const doc = isCpf ? row.original.cpf : row.original.cnpj;
          return (
            <OrgInlineEdit
              orgId={row.original.id}
              field={isCpf ? 'cpf' : 'cnpj'}
              value={doc ? (isCpf ? formatCpf(doc) : formatCnpj(doc)) : ''}
              placeholder={isCpf ? 'CPF' : 'CNPJ'}
              className="font-mono text-xs text-gray-700 whitespace-nowrap"
              onChange={(val) => {
                const digits = val.replace(/\D/g, '');
                if (digits !== (doc || '').replace(/\D/g, '')) {
                  inlinePatchMutation.mutate({
                    id: row.original.id,
                    data: isCpf ? { cpf: digits } : { cnpj: digits },
                  });
                }
              }}
            />
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        size: 115,
        accessorFn: (org) => (org.active === false ? 'Inativo' : 'Ativo'),
        cell: ({ row }) => <ActiveTag active={row.original.active !== false} />,
      },
      {
        id: 'clientes',
        header: 'Usuários',
        size: 90,
        meta: { align: 'right' },
        cell: ({ row }) => (
          <span className="text-xs text-gray-500">
            {row.original._count?.users || 0}
          </span>
        ),
      },
      {
        accessorKey: 'stateRegistration',
        header: 'Inscrição Estadual',
        cell: ({ row }) => (
          <OrgInlineEdit
            orgId={row.original.id}
            field="stateRegistration"
            value={row.original.stateRegistration || ''}
            placeholder="IE"
            className="text-xs text-gray-600"
            onChange={(val) => {
              if (val !== (row.original.stateRegistration || '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: { stateRegistration: val.trim() },
                });
              }
            }}
          />
        ),
      },
      {
        accessorKey: 'municipalRegistration',
        header: 'Inscrição Municipal',
        cell: ({ row }) => (
          <OrgInlineEdit
            orgId={row.original.id}
            field="municipalRegistration"
            value={row.original.municipalRegistration || ''}
            placeholder="IM"
            className="text-xs text-gray-600"
            onChange={(val) => {
              if (val !== (row.original.municipalRegistration || '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: { municipalRegistration: val.trim() },
                });
              }
            }}
          />
        ),
      },
      {
        accessorKey: 'workFolder',
        header: 'Pasta de Trabalho',
        cell: ({ row }) => (
          <OrgInlineEdit
            orgId={row.original.id}
            field="workFolder"
            value={row.original.workFolder || ''}
            placeholder="/pasta"
            className="text-xs font-mono text-gray-500"
            onChange={(val) => {
              if (val !== (row.original.workFolder || '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: { workFolder: val.trim() },
                });
              }
            }}
          />
        ),
      },
      {
        accessorKey: 'serviceType',
        header: 'Perfil',
        cell: ({ row }) => (
          <OrgInlineEdit
            orgId={row.original.id}
            field="serviceType"
            value={row.original.serviceType || ''}
            placeholder="Perfil"
            className="text-xs text-gray-600"
            onChange={(val) => {
              if (val !== (row.original.serviceType || '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: { serviceType: val.trim() },
                });
              }
            }}
          />
        ),
      },
      {
        accessorKey: 'healthStatus',
        header: 'Saúde',
        cell: ({ row }) => (
          <OrgInlineEdit
            orgId={row.original.id}
            field="healthStatus"
            value={row.original.healthStatus || ''}
            placeholder="Saúde"
            className="text-xs text-gray-600"
            onChange={(val) => {
              if (val !== (row.original.healthStatus || '')) {
                inlinePatchMutation.mutate({
                  id: row.original.id,
                  data: { healthStatus: val.trim() },
                });
              }
            }}
          />
        ),
      },
    ],
    [],
  );

  const screenConfigColumns = useMemo(() => {
    return orgColumns.map((c) => {
      const colId = (c as any).accessorKey ?? c.id ?? '';
      const label = typeof c.header === 'string' ? c.header : colId;
      const isVisible = screenConfig.grid.columnVisibility[colId] !== false;
      return { id: colId, label, isVisible };
    });
  }, [orgColumns, screenConfig.grid.columnVisibility]);

  const filteredOrgs = useMemo(() => {
    const base = (orgs ?? []).filter((org) => {
      if (filterStatus === 'ACTIVE' && org.active === false) return false;
      if (filterStatus === 'INACTIVE' && org.active !== false) return false;
      if (filterDocType === 'CNPJ' && org.documentType === 'CPF') return false;
      if (filterDocType === 'CPF' && org.documentType !== 'CPF') return false;
      if (filterSearch.trim()) {
        const query = filterSearch.toLowerCase().trim();
        const matchesName = org.name.toLowerCase().includes(query);
        const matchesLegal = org.legalName?.toLowerCase().includes(query);
        const matchesCnpj = org.cnpj?.includes(query);
        const matchesCpf = org.cpf?.includes(query);
        if (!matchesName && !matchesLegal && !matchesCnpj && !matchesCpf)
          return false;
      }
      return true;
    });
    return applyDynamicFilters(base, dynamicRules, ORG_FILTER_FIELDS);
  }, [orgs, filterStatus, filterDocType, filterSearch, dynamicRules]);

  const clientUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return (usersList ?? [])
      .filter((u) => u.role.includes('CLIENT'))
      .filter(
        (u) =>
          !query ||
          u.name.toLowerCase().includes(query) ||
          u.email.toLowerCase().includes(query),
      );
  }, [usersList, userSearch]);

  const filtersHideAllOrgs =
    !!orgs && orgs.length > 0 && filteredOrgs.length === 0;
  useEffect(() => {
    if (filtersHideAllOrgs) setSelectedOrgs([]);
  }, [filtersHideAllOrgs]);

  const clearFilters = () => {
    setFilterSearch('');
    setFilterStatus('ALL');
    setFilterDocType('ALL');
    setDynamicRules([]);
    setActiveSavedFilterId(null);
  };

  const handlePrevious = () => {
    if (focusedIndex > 0) {
      const newIdx = focusedIndex - 1;
      setFocusedIndex(newIdx);
      const target = filteredOrgs[newIdx];
      if (target) {
        setSelectedOrgs([target]);
        if (mode === 'form' && detailOrgId) {
          openDetail(target.id);
        }
      }
    }
  };

  const handleNext = () => {
    if (focusedIndex < filteredOrgs.length - 1) {
      const newIdx = focusedIndex + 1;
      setFocusedIndex(newIdx);
      const target = filteredOrgs[newIdx];
      if (target) {
        setSelectedOrgs([target]);
        if (mode === 'form' && detailOrgId) {
          openDetail(target.id);
        }
      }
    }
  };

  // DMTE-560: a lixeira exclui de verdade, depois de consultar os vínculos no pop-up do DS.
  const handleDelete = () => {
    const targets =
      selectedOrgs.length > 0
        ? selectedOrgs
        : detailOrgId && orgDetail
          ? [orgDetail]
          : [];
    if (targets.length > 0) setDeleteTargets(targets);
  };

  const handleDeleted = ({ deleted, failed }: OrganizationDeleteResult) => {
    setSelectedOrgs((current) =>
      current.filter((org) => failed.includes(org.id)),
    );
    if (failed.length === 0) setGridKey((key) => key + 1);
    if (detailOrgId && deleted.includes(detailOrgId)) {
      setDetailOrgId(null);
      setMode('list');
    }
    void queryClient.invalidateQueries({ queryKey: ['organizations'] });
  };

  const handleClone = () => {
    const active = selectedOrgs[0] ?? filteredOrgs[focusedIndex];
    if (!active) return;
    setValue('name', `${active.name} (Cópia)`);
    setValue('legalName', active.legalName ?? '');
    setValue('documentType', active.documentType ?? 'CNPJ');
    setValue('workFolder', active.workFolder ?? '');
    setDetailOrgId(null);
    setIsCnpjDataLocked(false);
    setMode('form');
  };

  const toolbarActions = [
    {
      label: 'Cadastrar manualmente',
      icon: FilePlus,
      onClick: () => {
        reset();
        setCreateError(null);
        setDetailOrgId(null);
        setIsCnpjDataLocked(false);
        setMode('form');
      },
    },
    {
      label: 'Cadastrar por CNPJ',
      icon: Plus,
      onClick: () => {
        setCnpjModalInput('');
        setCnpjModalError(null);
        setIsCnpjModalOpen(true);
      },
    },
    {
      label: 'Consultar CNPJ na Receita',
      icon: Search,
      onClick: () => {
        const active = selectedOrgs[0] ?? filteredOrgs[focusedIndex];
        if (active?.cnpj) {
          cnpjLookupMutation.mutate(active.cnpj);
        }
      },
    },
    {
      label: 'Atualizar dados pela Receita',
      icon: RefreshCw,
      onClick: () => {
        const active = selectedOrgs[0] ?? filteredOrgs[focusedIndex];
        if (!active?.cnpj) return;
        api
          .get<CnpjLookupResult>('/organizations/cnpj-lookup', {
            params: { cnpj: active.cnpj },
          })
          .then(({ data }) =>
            inlinePatchMutation.mutate({
              id: active.id,
              data: {
                legalName: data.legalName,
                ...(data.tradeName ? { name: data.tradeName } : {}),
              },
            }),
          )
          .catch(() =>
            setCnpjLookupError(
              'CNPJ não encontrado ou inválido. Verifique e tente novamente.',
            ),
          );
      },
    },
  ];

  if (!isAdmin) {
    return (
      <div className="space-y-2">
        <h1 className="text-[18px] font-semibold text-gray-900">Clientes</h1>
        <p className="text-sm text-gray-500">
          Somente administradores podem gerenciar empresas.
        </p>
      </div>
    );
  }

  return (
    <EzPageLayout
      header={
        <EzPageHeader
          title="Clientes"
          showBackButton={mode === 'form'}
          onBack={backToList}
        />
      }
    >
      <div className="space-y-6">
        {isLoadingOrgs ? (
          <EzSpinner label="Carregando…" />
        ) : isErrorOrgs && !orgs ? (
          // ORG-06 (#470): falha de rede não pode parecer lista vazia nem spinner infinito.
          <EzErrorCard
            variant="error"
            title="Não foi possível carregar os clientes."
            description="Verifique a conexão e tente novamente."
            onRetry={() => void refetchOrgs()}
          />
        ) : (
          <div className="bg-white rounded-[10px] border border-gray-200 overflow-hidden shadow-xs flex flex-col">
            {/* Sankhya Standard Entity Toolbar */}
            <EzEntityToolbar
              viewMode={mode === 'list' ? 'GRID' : 'FORM'}
              onToggleViewMode={(nextMode) => {
                if (nextMode === 'FORM') {
                  const active =
                    selectedOrgs[0] ??
                    filteredOrgs[focusedIndex] ??
                    filteredOrgs[0];
                  if (active) {
                    openDetail(active.id);
                  } else {
                    reset();
                    setDetailOrgId(null);
                    setMode('form');
                  }
                } else {
                  backToList();
                }
              }}
              isFilterOpen={isFilterPanelOpen}
              onToggleFilter={() => setIsFilterPanelOpen((prev) => !prev)}
              hasPrevious={focusedIndex > 0}
              onPrevious={handlePrevious}
              hasNext={focusedIndex < filteredOrgs.length - 1}
              onNext={handleNext}
              selectedCount={selectedOrgs.length || (detailOrgId ? 1 : 0)}
              onDelete={handleDelete}
              onClone={handleClone}
              onRefresh={() => {
                void queryClient.invalidateQueries({
                  queryKey: ['organizations'],
                });
                if (detailOrgId) {
                  void queryClient.invalidateQueries({
                    queryKey: ['organizations', detailOrgId],
                  });
                }
              }}
              onOpenGridConfig={() => {
                setScreenConfigInitialTab('grid');
                setIsScreenConfigModalOpen(true);
              }}
              onOpenFormConfig={() => {
                setScreenConfigInitialTab('form');
                setIsScreenConfigModalOpen(true);
              }}
              onOpenScreenConfig={() => {
                setScreenConfigInitialTab(mode === 'form' ? 'form' : 'grid');
                setIsScreenConfigModalOpen(true);
              }}
              recordCountText={
                mode === 'form' && detailOrgId
                  ? `${focusedIndex >= 0 ? focusedIndex + 1 : 1} de ${filteredOrgs.length}`
                  : undefined
              }
              actions={toolbarActions}
            />

            {inlineError && (
              <EzAlert variant="error" onClose={() => setInlineError(null)}>
                {inlineError}
              </EzAlert>
            )}

            {mode === 'list' && (
              <div className="relative flex flex-1 overflow-hidden min-h-[420px]">
                {/* Lateral Filter Drawer com Filtros Dinâmicos e Filtros Salvos */}
                <EzFilterDrawer
                  isOpen={isFilterPanelOpen}
                  onClose={() => setIsFilterPanelOpen(false)}
                  onClear={clearFilters}
                  title="Filtros de Clientes"
                  savedFilters={screenConfig.savedFilters}
                  activeSavedFilterId={activeSavedFilterId}
                  onApplySavedFilter={(sf) => {
                    setActiveSavedFilterId(sf.id);
                    if (sf.criteria.search !== undefined)
                      setFilterSearch(sf.criteria.search);
                    if (sf.criteria.status !== undefined)
                      setFilterStatus(sf.criteria.status);
                    if (sf.criteria.docType !== undefined)
                      setFilterDocType(sf.criteria.docType);
                    setDynamicRules(
                      Array.isArray(sf.criteria.rules) ? sf.criteria.rules : [],
                    );
                  }}
                  onSaveCurrentFilter={(name) => {
                    saveFilter(name, {
                      search: filterSearch,
                      status: filterStatus,
                      docType: filterDocType,
                      rules: dynamicRules,
                    });
                  }}
                  onDeleteSavedFilter={(id) => {
                    deleteFilter(id);
                    if (activeSavedFilterId === id)
                      setActiveSavedFilterId(null);
                  }}
                >
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="filter-search-input"
                        className="text-xs font-medium text-gray-700"
                      >
                        Buscar Parceiro
                      </label>
                      <EzTextInput
                        id="filter-search-input"
                        placeholder="Nome, Razão Social, CNPJ…"
                        value={filterSearch}
                        onChange={(e) => setFilterSearch(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="filter-status-select"
                        className="text-xs font-medium text-gray-700"
                      >
                        Status
                      </label>
                      <EzComboBox
                        id="filter-status-select"
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value as any)}
                      >
                        <option value="ALL">Todos os status</option>
                        <option value="ACTIVE">Apenas Ativos</option>
                        <option value="INACTIVE">Apenas Inativos</option>
                      </EzComboBox>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="filter-doctype-select"
                        className="text-xs font-medium text-gray-700"
                      >
                        Tipo de Documento
                      </label>
                      <EzComboBox
                        id="filter-doctype-select"
                        value={filterDocType}
                        onChange={(e) =>
                          setFilterDocType(e.target.value as any)
                        }
                      >
                        <option value="ALL">Todos os documentos</option>
                        <option value="CNPJ">Pessoa Jurídica (CNPJ)</option>
                        <option value="CPF">Pessoa Física (CPF)</option>
                      </EzComboBox>
                    </div>

                    <EzDynamicFilter
                      fields={ORG_FILTER_FIELDS}
                      rules={dynamicRules}
                      onChange={setDynamicRules}
                    />
                  </div>
                </EzFilterDrawer>

                {/* Grid Content */}
                <div
                  data-testid="organizations-grid-content"
                  className="isolate flex-1 p-3 overflow-x-auto touch-pan-x touch-pan-y overscroll-x-contain min-w-0 flex flex-col"
                >
                  {orgs?.length === 0 ? (
                    <div className="p-4">
                      <EzEmptyCard title="Nenhuma empresa cadastrada ainda." />
                    </div>
                  ) : filtersHideAllOrgs ? (
                    // ORG-06 (#470): os filtros zeraram a lista; a grade desmonta e a seleção é descartada pelo efeito acima.
                    <div className="p-4">
                      <EzEmptyCard
                        title="Nenhum cliente encontrado"
                        description="Nenhum cliente corresponde aos filtros aplicados."
                        action={
                          <EzButton
                            variant="secondary"
                            size="small"
                            label="Limpar filtros"
                            onClick={clearFilters}
                          />
                        }
                      />
                    </div>
                  ) : (
                    <InlineCellContext.Provider value={inlineCells}>
                      <EzEntityGrid
                        tableLabel="Organizações"
                        key={gridKey}
                        columns={orgColumns}
                        data={filteredOrgs}
                        showRowNumbers
                        compactBelowSm
                        enableColumnGrouping={false}
                        selectable
                        showGridCornerMenu
                        enableColumnMenu
                        enableColumnFilters
                        zebraStriping
                        density={screenConfig.grid.density}
                        initialColumnVisibility={
                          screenConfig.grid.columnVisibility
                        }
                        showStatusBar={false}
                        enableColumnReorder
                        columnOrder={screenConfig.grid.columnOrder}
                        onColumnOrderChange={setColumnOrder}
                        pageSize={10}
                        onSelectionChange={(selected) => {
                          setSelectedOrgs(selected);
                          if (selected.length > 0) {
                            const idx = filteredOrgs.findIndex(
                              (o) => o.id === selected[0].id,
                            );
                            if (idx !== -1) setFocusedIndex(idx);
                          }
                        }}
                      />
                    </InlineCellContext.Provider>
                  )}
                </div>
              </div>
            )}

            {mode === 'form' && !detailOrgId && (
              <form
                onSubmit={handleSubmit((values) =>
                  createMutation.mutate(values),
                )}
                noValidate
                className="p-5 space-y-5"
              >
                {createError && (
                  <EzAlert variant="error" onClose={() => setCreateError(null)}>
                    {createError}
                  </EzAlert>
                )}
                <div className="bg-white rounded-[8px] border border-gray-200 p-4 space-y-4">
                  <div className="border-b border-gray-100 pb-2.5 flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-gray-900">
                        Nova Empresa
                      </h2>
                      <p className="text-xs text-gray-500">
                        Preencha os dados cadastrais do cliente.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-6 gap-3.5">
                    <div className="md:col-span-2">
                      <EzComboBox
                        id="org-document-type"
                        label="Tipo de Documento"
                        {...register('documentType')}
                      >
                        <option value="CNPJ">CNPJ (Pessoa Jurídica)</option>
                        <option value="CPF">CPF (Pessoa Física)</option>
                      </EzComboBox>
                    </div>

                    {documentType === 'CPF' ? (
                      <div className="md:col-span-2">
                        <EzTextInput
                          id="org-cpf"
                          label="CPF"
                          placeholder="000.000.000-00"
                          {...register('cpf')}
                        />
                      </div>
                    ) : (
                      <div className="md:col-span-2 flex items-end gap-2">
                        <div className="flex-1">
                          <EzTextInput
                            id="org-cnpj"
                            label="CNPJ"
                            placeholder="00.000.000/0000-00"
                            disabled={isCnpjDataLocked}
                            hasError={!!errors.cnpj}
                            message={errors.cnpj?.message}
                            {...register('cnpj')}
                          />
                        </div>
                        <EzButton
                          type="button"
                          variant="secondary"
                          leftIcon={Search}
                          disabled={
                            cnpjLookupMutation.isPending || isCnpjDataLocked
                          }
                          onClick={() => {
                            const cnpj = getValues('cnpj');
                            if (cnpj) cnpjLookupMutation.mutate(cnpj);
                          }}
                        >
                          Buscar CNPJ
                        </EzButton>
                      </div>
                    )}

                    <div className="md:col-span-2">
                      <EzTextInput
                        id="org-work-folder"
                        label="Pasta de Trabalho"
                        {...register('workFolder')}
                      />
                    </div>

                    <div className="md:col-span-3">
                      <EzTextInput
                        id="org-name"
                        label="Nome Fantasia"
                        hasError={!!errors.name}
                        message={errors.name?.message}
                        {...register('name')}
                      />
                    </div>

                    <div className="md:col-span-3 flex items-end gap-2">
                      <div className="flex-1">
                        <EzTextInput
                          id="org-legal-name"
                          label="Razão Social"
                          disabled={isCnpjDataLocked}
                          message={
                            isCnpjDataLocked
                              ? 'Dado oficial da Receita Federal — obtido via Buscar CNPJ.'
                              : undefined
                          }
                          {...register('legalName')}
                        />
                      </div>
                      {isCnpjDataLocked && (
                        <EzButton
                          type="button"
                          variant="tertiary"
                          size="small"
                          onClick={() => setIsCnpjDataLocked(false)}
                        >
                          Editar manualmente
                        </EzButton>
                      )}
                    </div>

                    <div className="md:col-span-3">
                      <EzTextInput
                        id="org-state-registration"
                        label="Inscrição Estadual"
                        {...register('stateRegistration')}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <EzTextInput
                        id="org-municipal-registration"
                        label="Inscrição Municipal"
                        {...register('municipalRegistration')}
                      />
                    </div>
                  </div>

                  {cnpjLookupError && (
                    <EzAlert
                      variant="error"
                      onClose={() => setCnpjLookupError(null)}
                    >
                      {cnpjLookupError}
                    </EzAlert>
                  )}
                </div>

                <div className="bg-white rounded-[8px] border border-gray-200 p-4 space-y-4">
                  <div className="border-b border-gray-100 pb-2.5">
                    <h3 className="text-sm font-semibold text-gray-900">
                      Parâmetros & Faturamento
                    </h3>
                    <p className="text-xs text-gray-500">
                      Configurações de visibilidade, cobrança e observações do
                      cliente.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    <EzTextInput
                      id="org-billing-emails-create"
                      label="E-mails de Faturamento"
                      placeholder="ex: financeiro@cliente.com"
                      {...register('billingEmails')}
                    />
                    <EzTextInput
                      id="org-billing-due-day-create"
                      label="Dia de Vencimento"
                      type="number"
                      min="1"
                      max="31"
                      placeholder="ex: 10"
                      {...register('billingDueDay')}
                    />
                    <div className="flex flex-col justify-center space-y-2 pt-2">
                      <EzCheck
                        id="org-visible"
                        label="Visível para clientes"
                        {...register('visibleToClients')}
                      />
                      <EzCheck
                        id="org-quarterly"
                        label="Faturamento quarteirizado"
                        {...register('quarterlyBilling')}
                      />
                    </div>
                  </div>

                  <EzTextArea
                    id="org-notes"
                    label="Anotações"
                    rows={3}
                    {...register('notes')}
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <EzButton
                    type="button"
                    variant="tertiary"
                    onClick={backToList}
                  >
                    Cancelar
                  </EzButton>
                  <EzButton type="submit" disabled={createMutation.isPending}>
                    Cadastrar
                  </EzButton>
                </div>
              </form>
            )}

            {mode === 'form' &&
              detailOrgId &&
              (isLoadingDetail || !orgDetail ? (
                <div className="p-8">
                  <EzSpinner label="Carregando…" />
                </div>
              ) : (
                <div className="p-5 space-y-5">
                  <OrganizationDetailSummary
                    orgDetail={orgDetail}
                    updateOrgMutation={updateOrgMutation}
                    setPendingConfirm={setPendingConfirm}
                  />

                  <EzTabs
                    tabs={[
                      { id: 'general', label: 'Geral' },
                      { id: 'users', label: 'Usuários' },
                      { id: 'resources', label: 'Recursos' },
                      { id: 'relationships', label: 'Mesas e grupos' },
                      { id: 'billing', label: 'Faturamento' },
                    ]}
                    activeTab={detailTab}
                    onChange={(tabId) =>
                      setDetailTab(tabId as OrganizationDetailTab)
                    }
                  />

                  {detailTab === 'general' && (
                    <div className="space-y-4">
                      <OrganizationGeneralForm
                        legalNameValue={generalDraft?.legalName ?? ''}
                        nameValue={generalDraft?.name ?? ''}
                        setGeneralDraft={setGeneralDraft}
                        generalErrors={generalErrors}
                        setGeneralErrors={setGeneralErrors}
                        generalSaveError={generalSaveError}
                        setGeneralSaveError={setGeneralSaveError}
                        generalDirty={generalDirty}
                        saveGeneral={saveGeneral}
                        saveGeneralMutation={saveGeneralMutation}
                      />
                      <OrganizationProfileSection
                        profileDraft={profileDraft}
                        setProfileDraft={setProfileDraft}
                        updateOrgMutation={updateOrgMutation}
                      />
                      <OrganizationAddressesSection
                        orgDetail={orgDetail}
                        registerAddress={registerAddress}
                        handleAddressSubmit={handleAddressSubmit}
                        addressErrors={addressErrors}
                        addAddressMutation={addAddressMutation}
                        removeAddressMutation={removeAddressMutation}
                        setPendingConfirm={setPendingConfirm}
                      />
                      <OrganizationContactsSection
                        orgDetail={orgDetail}
                        registerContact={registerContact}
                        handleContactSubmit={handleContactSubmit}
                        contactErrors={contactErrors}
                        addContactMutation={addContactMutation}
                        removeContactMutation={removeContactMutation}
                        setPendingConfirm={setPendingConfirm}
                      />
                    </div>
                  )}

                  {detailTab === 'users' && (
                    <OrganizationUsersTab
                      orgDetail={orgDetail}
                      detailOrgId={detailOrgId}
                      orgs={orgs}
                      clientUsers={clientUsers}
                      isLoadingUsers={isLoadingUsers}
                      userSearch={userSearch}
                      setUserSearch={setUserSearch}
                      attachUserMutation={attachUserMutation}
                      setPendingConfirm={setPendingConfirm}
                    />
                  )}

                  {detailTab === 'resources' && (
                    <EzEmptyCard
                      title="Nenhum recurso cadastrado"
                      description="O Aponta ainda não possui um módulo de Recursos (ativos/equipamentos) por cliente. Esta aba ainda não tem funcionalidade."
                    />
                  )}

                  {detailTab === 'relationships' && (
                    <div className="space-y-6">
                      <OrganizationDesksSection
                        orgDetail={orgDetail}
                        availableDesksToLink={availableDesksToLink}
                        linkDeskId={linkDeskId}
                        setLinkDeskId={setLinkDeskId}
                        linkDeskMutation={linkDeskMutation}
                        unlinkDeskMutation={unlinkDeskMutation}
                      />
                      <OrganizationAgentGroupsSection
                        orgDetail={orgDetail}
                        userOptions={userOptions}
                        newGroupMemberIds={newGroupMemberIds}
                        setNewGroupMemberIds={setNewGroupMemberIds}
                        registerAgentGroup={registerAgentGroup}
                        handleAgentGroupSubmit={handleAgentGroupSubmit}
                        agentGroupErrors={agentGroupErrors}
                        createAgentGroupMutation={createAgentGroupMutation}
                        removeAgentGroupMutation={removeAgentGroupMutation}
                        setPendingConfirm={setPendingConfirm}
                      />
                    </div>
                  )}

                  {detailTab === 'billing' && (
                    <OrganizationBillingTab
                      orgDetail={orgDetail}
                      billingDraft={billingDraft}
                      setBillingDraft={setBillingDraft}
                      updateOrgMutation={updateOrgMutation}
                    />
                  )}
                </div>
              ))}
          </div>
        )}
      </div>

      {isScreenConfigModalOpen && (
        <EzEntityScreenConfigModal
          columns={screenConfigColumns}
          onToggleColumn={(colId) =>
            setColumnVisibility((prev) => ({
              ...prev,
              [colId]: !prev[colId],
            }))
          }
          density={screenConfig.grid.density}
          onDensityChange={setDensity}
          formLayout={screenConfig.form.layout}
          onFormLayoutChange={setFormLayout}
          onRestoreDefaults={restoreDefaults}
          onClose={() => setIsScreenConfigModalOpen(false)}
          initialTab={screenConfigInitialTab}
        />
      )}

      {/* DMTE-559: CNPJ/CPF repetido bloqueia o cadastro e avisa em pop-up */}
      <EzModal
        isOpen={duplicateDocument !== null}
        onClose={() => setDuplicateDocument(null)}
        title={duplicateTitle}
        aria-label={duplicateTitle}
        maxWidth="sm"
        trapFocus
        footer={
          <div className="flex justify-end">
            <EzButton
              variant="primary"
              size="small"
              autoFocus
              onClick={() => setDuplicateDocument(null)}
            >
              Entendi
            </EzButton>
          </div>
        }
      >
        <p className="p-1 text-sm text-gray-700">
          {duplicateDocument} Confira o número digitado ou use o cadastro
          existente.
        </p>
      </EzModal>

      {/* Modal: Cadastrar Parceiro por CNPJ (Sankhya / Receita Federal parity) */}
      <EzModal
        isOpen={isCnpjModalOpen}
        onClose={() => {
          setIsCnpjModalOpen(false);
          setCnpjModalError(null);
        }}
        title="Cadastrar Parceiro por CNPJ"
        maxWidth="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <EzButton
              variant="secondary"
              size="small"
              onClick={() => setIsCnpjModalOpen(false)}
            >
              Cancelar
            </EzButton>
            <EzButton
              variant="primary"
              size="small"
              disabled={isLookingUpCnpjModal || !cnpjModalInput.trim()}
              onClick={handleCnpjModalSubmit}
            >
              {isLookingUpCnpjModal
                ? 'Consultando…'
                : 'Consultar e Abrir Cadastro'}
            </EzButton>
          </div>
        }
      >
        <div className="space-y-3 p-1">
          <p className="text-xs text-gray-600">
            Informe o CNPJ da empresa. Os dados cadastrais (Razão Social, Nome
            Fantasia, Endereço) serão consultados automaticamente na Receita
            Federal para pré-preenchimento do formulário.
          </p>
          <div className="space-y-1">
            <label
              htmlFor="cnpj-modal-input"
              className="text-xs font-medium text-gray-700"
            >
              CNPJ
            </label>
            <EzTextInput
              id="cnpj-modal-input"
              placeholder="00.000.000/0000-00"
              value={cnpjModalInput}
              onChange={(e) => setCnpjModalInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCnpjModalSubmit();
              }}
              autoFocus
            />
          </div>
          {cnpjModalError && (
            <EzAlert variant="error" onClose={() => setCnpjModalError(null)}>
              {cnpjModalError}
            </EzAlert>
          )}
        </div>
      </EzModal>
      {deleteTargets && (
        <OrganizationDeleteDialog
          targets={deleteTargets}
          onClose={() => setDeleteTargets(null)}
          onDone={handleDeleted}
        />
      )}
      <EzDialog
        open={pendingConfirm !== null}
        title={pendingConfirm?.title ?? ''}
        message={pendingConfirm?.message ?? ''}
        variant={pendingConfirm?.variant}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={() => {
          const confirmed = pendingConfirm;
          setPendingConfirm(null);
          confirmed?.onConfirm();
        }}
      />
    </EzPageLayout>
  );
}

export default OrganizationsPage;
