import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../../lib/api';
import type { TicketPriority } from '../../hooks/useTickets';
import { priorityLabels } from './TicketCard';
import type { CatalogItem } from '../../pages/CreateTicketPage';
import type { CommercialOpening } from '../../hooks/useCommercialOpening';
import { useAuthStore } from '../../stores/authStore';

// DS Components
import { EzAlert, EzButton, EzDateInput, EzForm } from '../ds';
import { TicketFormClassificationFields } from './TicketFormClassificationFields';
import { TicketFormContentFields } from './TicketFormContentFields';
import { TicketFormRelationFields } from './TicketFormRelationFields';
import { useEffect, useId, useRef, useState } from 'react';
import { CalendarClock } from 'lucide-react';

interface ServiceDesk {
  id: string;
  name: string;
  displayName?: string | null;
  active?: boolean;
  acceptingNewTickets?: boolean;
  internalUse?: boolean;
  organizations?: { id: string }[];
  requireAttachments?: boolean;
  priorities?: {
    ticketPriority: TicketPriority;
    enabled: boolean;
    label?: string;
  }[];
}
interface Organization {
  id: string;
  name: string;
  active?: boolean;
}
interface UserData {
  id: string;
  name: string;
  organizationId?: string;
}

const priorities = Object.keys(priorityLabels) as TicketPriority[];

export const ticketFormSchema = z.object({
  title: z.string().trim().min(1, 'Título é obrigatório'),
  description: z.string().trim().min(1, 'Descrição é obrigatória'),
  // Cliente e solicitante seguem opcionais. A atribuição comercial é
  // derivada no envio e nunca altera a identidade de quem abriu o chamado.
  organizationId: z.string().optional(),
  serviceDeskId: z.string().min(1, 'Mesa é obrigatória'),
  requesterId: z.string().optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  parentProtocol: z.string().optional(),
  followersIds: z.array(z.string()).optional(),
  scheduledDate: z.string().optional(),
  attachments: z.array(z.custom<File>()).optional(),
});

export type TicketFormValues = z.infer<typeof ticketFormSchema> & {
  commercialOrganizationId?: string;
};

interface TicketFormProps {
  onSubmit: (values: TicketFormValues & { saveAndNew?: boolean }) => void;
  isSubmitting?: boolean;
  submitError?: string | null;
  catalogOverride?: CatalogItem | null;
  /** Cliente escolhido no catálogo: chega preenchido e travado. */
  lockedOrganizationId?: string;
  commercialOpening?: CommercialOpening;
  onCorrectCustomer?: () => void;
  /** Avisa a página quando o formulário passa a ter (ou deixa de ter) alterações não enviadas. */
  onDirtyChange?: (dirty: boolean) => void;
}

interface ParentTicketRow {
  protocol: string;
  title: string;
}

const PARENT_SEARCH_DEBOUNCE_MS = 300;
const PARENT_SEARCH_LIMIT = '20';

export function TicketForm({
  onSubmit,
  isSubmitting,
  submitError,
  catalogOverride,
  lockedOrganizationId,
  commercialOpening,
  onCorrectCustomer,
  onDirtyChange,
}: TicketFormProps) {
  const currentUser = useAuthStore((state) => state.user);

  // Queries (Mocking relations missing in Prisma for UI completion)
  const { data: orgs = [] } = useQuery({
    queryKey: ['organizations', { active: true }],
    queryFn: async () => {
      // Tiflux-parity: clientes inativos não devem aparecer como opção ao abrir tickets (issue #56).
      const { data: activeOrganizations } = await api.get<Organization[]>(
        '/organizations',
        {
          params: { active: true },
        },
      );
      return activeOrganizations;
    },
  });

  const { data: serviceDesks = [], isPending: loadingDesks } = useQuery({
    queryKey: ['service-desks'],
    queryFn: async () => {
      const { data: deskOptions } =
        await api.get<ServiceDesk[]>('/service-desks');
      return deskOptions;
    },
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: async () => {
      // Endpoint to ideally list all users
      const { data: requesters } = await api
        .get<UserData[]>('/users')
        .catch(() => ({ data: [] }));
      return requesters.length
        ? requesters
        : currentUser
          ? [{ id: currentUser.sub, name: currentUser.email }]
          : [];
    },
  });

  // Ticket Pai: busca remota por protocolo/título (GET /tickets?search=), em vez de carregar só a
  // 1ª página da fila. O escopo de tenant/mesa continua no backend.
  const [parentSearch, setParentSearch] = useState('');
  const [debouncedParentSearch, setDebouncedParentSearch] = useState('');
  const [selectedParent, setSelectedParent] = useState<{
    label: string;
    value: string;
  } | null>(null);
  useEffect(() => {
    const timer = setTimeout(
      () => setDebouncedParentSearch(parentSearch.trim()),
      PARENT_SEARCH_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [parentSearch]);

  const { data: tickets = [] } = useQuery({
    queryKey: ['tickets-parent-options', debouncedParentSearch],
    queryFn: async () => {
      const { data: parentTickets } = await api
        .get<{ data: ParentTicketRow[] } | ParentTicketRow[]>('/tickets', {
          params: {
            limit: PARENT_SEARCH_LIMIT,
            ...(debouncedParentSearch ? { search: debouncedParentSearch } : {}),
          },
        })
        .catch(() => ({ data: [] as ParentTicketRow[] }));
      const rows = Array.isArray(parentTickets)
        ? parentTickets
        : (parentTickets?.data ?? []);
      return rows.map((t) => ({
        protocol: t.protocol,
        title: t.title,
      }));
    },
    placeholderData: keepPreviousData,
  });

  const isClientBase =
    currentUser?.role === 'CLIENT' || currentUser?.role === 'CLIENT_MASTER';

  const {
    register,
    setValue,
    handleSubmit,
    control,
    watch,
    formState: { errors, isDirty },
  } = useForm<TicketFormValues>({
    resolver: zodResolver(ticketFormSchema),
    defaultValues: {
      title: catalogOverride?.title || '',
      description: '',
      organizationId: isClientBase
        ? currentUser?.organizationId || ''
        : (lockedOrganizationId ?? ''),
      serviceDeskId: catalogOverride?.defaultServiceDeskId || '',
      requesterId: currentUser?.role === 'CLIENT' ? currentUser?.sub || '' : '',
      priority: catalogOverride?.defaultPriority || 'MEDIUM',
      followersIds: [],
      // O cálculo de isDirty compara também as chaves dos campos opcionais montados.
      parentProtocol: undefined,
      attachments: undefined,
    },
  });

  const watchOrgId = watch('organizationId');
  const watchDeskId = watch('serviceDeskId');
  const scheduleId = useId();
  const [showSchedule, setShowSchedule] = useState(false);
  const [attachmentsRequiredError, setAttachmentsRequiredError] =
    useState(false);
  const uploadRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const availableDesks = serviceDesks.filter((desk) => {
    if (desk.active === false || desk.acceptingNewTickets === false)
      return false;
    if (isClientBase && desk.internalUse === true) return false;
    // Mesmo critério de deskServesOrganization na API: mesa sem Cliente vinculado é global.
    if (
      !isClientBase &&
      watchOrgId &&
      desk.organizations?.length &&
      !desk.organizations.some((org) => org.id === watchOrgId)
    )
      return false;
    return true;
  });
  const selectedDesk = availableDesks.find((desk) => desk.id === watchDeskId);
  const [correcting, setCorrecting] = useState(false);
  const [requestedCustomer, setRequestedCustomer] = useState('');
  const assigning = commercialOpening === 'assign' && !!watchOrgId;
  // Se o acesso mudar durante a edição, nunca converter silenciosamente
  // uma atribuição já solicitada em mero filtro.
  useEffect(() => {
    if (assigning || !watchOrgId) setRequestedCustomer(watchOrgId ?? '');
  }, [assigning, watchOrgId]);
  useEffect(() => {
    if (correcting) document.getElementById('ticket-organization')?.focus();
  }, [correcting]);
  const revoked =
    !!watchOrgId &&
    requestedCustomer === watchOrgId &&
    commercialOpening === 'filter';
  const incompatible =
    assigning &&
    !loadingDesks &&
    !!watchDeskId &&
    !selectedDesk?.organizations?.some((org) => org.id === watchOrgId);
  const checking =
    !!watchOrgId &&
    (commercialOpening === 'checking' || (assigning && loadingDesks));
  const blocked = checking || revoked || incompatible;
  const locked = !!lockedOrganizationId && !correcting;
  const availablePriorities = selectedDesk?.priorities?.length
    ? selectedDesk.priorities.filter((priority) => priority.enabled)
    : priorities.map((p) => ({
        ticketPriority: p,
        enabled: true,
        label: priorityLabels[p],
      }));

  const showAttachmentsError =
    attachmentsRequiredError &&
    !!selectedDesk?.requireAttachments &&
    !watch('attachments')?.length;

  const availableRequesters = users.filter((u) => {
    if (currentUser?.role === 'CLIENT') return u.id === currentUser?.sub;
    if (watchOrgId)
      return u.organizationId === watchOrgId || u.id === currentUser?.sub;
    return true;
  });

  const orgOptions = orgs.map((o) => ({ label: o.name, value: o.id }));
  const requesterOptions = availableRequesters.map((u) => ({
    label: u.name,
    value: u.id,
  }));
  // O vínculo usa o protocolo único. Uma opção sem protocolo não pode ser vinculada.
  const fetchedParentOptions = tickets
    .filter((ticket) => ticket.protocol?.trim())
    .map(({ protocol, title }) => ({
      label: `#${protocol} - ${title}`,
      value: protocol,
    }));
  // O pai escolhido continua nas opções mesmo que a busca seguinte não o devolva.
  const ticketOptions =
    selectedParent &&
    !fetchedParentOptions.some(
      (option) => option.value === selectedParent.value,
    )
      ? [selectedParent, ...fetchedParentOptions]
      : fetchedParentOptions;
  const followerOptions = users.map((u) => ({ label: u.name, value: u.id }));

  // Mesa que exige anexo: sem arquivo não envia; o erro fica junto do upload e o foco vai para ele.
  const submitValues = (values: TicketFormValues, saveAndNew?: boolean) => {
    if (blocked) return;
    if (selectedDesk?.requireAttachments && !values.attachments?.length) {
      setAttachmentsRequiredError(true);
      uploadRef.current?.focus();
      return;
    }
    onSubmit({
      ...values,
      ...(saveAndNew ? { saveAndNew: true } : {}),
      ...(assigning ? { commercialOrganizationId: watchOrgId } : {}),
    });
  };

  return (
    <EzForm
      onSubmit={handleSubmit((values) => submitValues(values))}
      noValidate
      className="w-full gap-6 bg-surface p-6 md:p-8 rounded-card border border-gray-100 shadow-card"
    >
      <TicketFormClassificationFields
        control={control}
        errors={errors}
        orgOptions={orgOptions}
        requesterOptions={requesterOptions}
        availableDesks={availableDesks}
        availablePriorities={availablePriorities}
        isClientRole={currentUser?.role === 'CLIENT'}
        catalogOverride={catalogOverride}
        lockedOrganizationId={locked ? lockedOrganizationId : undefined}
        customerHint={
          checking
            ? 'Verificando acesso…'
            : assigning && !incompatible
              ? 'Define a empresa comercial deste chamado.'
              : commercialOpening === 'filter' && !revoked
                ? 'Apenas filtra as mesas e os solicitantes.'
                : undefined
        }
      />
      {(incompatible || revoked) && !checking && (
        <EzAlert variant="warning">
          {revoked
            ? 'A atribuição comercial está indisponível. Retire o cliente para continuar.'
            : 'O cliente não está vinculado a esta mesa. Selecione uma combinação vinculada ou retire o cliente.'}
        </EzAlert>
      )}
      {locked &&
        !checking &&
        (incompatible || revoked || (assigning && submitError)) && (
          <EzButton
            type="button"
            disabled={isSubmitting}
            variant="secondary"
            label="Trocar cliente"
            onClick={() => {
              setValue('organizationId', '', { shouldDirty: true });
              setCorrecting(true);
              onCorrectCustomer?.();
            }}
          />
        )}

      <TicketFormContentFields
        control={control}
        register={register}
        errors={errors}
        catalogOverride={catalogOverride}
        uploadRef={uploadRef}
        showAttachmentsError={showAttachmentsError}
        requireAttachments={!!selectedDesk?.requireAttachments}
      />

      <TicketFormRelationFields
        control={control}
        ticketOptions={ticketOptions}
        followerOptions={followerOptions}
        setParentSearch={setParentSearch}
        setSelectedParent={setSelectedParent}
      />

      {submitError && <EzAlert variant="error">{submitError}</EzAlert>}

      {/* Anuncia o envio a leitores de tela; só existe enquanto envia, para não repetir o role=status de outros avisos da tela. */}
      {isSubmitting && (
        <p role="status" className="sr-only">
          Criando chamado…
        </p>
      )}

      <div className="flex flex-col sm:flex-row sm:flex-wrap items-start justify-between gap-4 pt-2">
        <div className="flex flex-col items-center gap-2 w-full sm:w-auto sm:items-start">
          <EzButton
            type="button"
            variant="tertiary"
            leftIcon={CalendarClock}
            className="w-full px-2 sm:w-auto sm:px-4"
            aria-expanded={showSchedule}
            aria-controls={showSchedule ? scheduleId : undefined}
            onClick={() => setShowSchedule(!showSchedule)}
            label={showSchedule ? 'Cancelar Agendamento' : 'Agendar Ticket'}
          />
          {showSchedule && (
            <div className="animate-in fade-in slide-in-from-top-4 duration-300">
              <Controller
                name="scheduledDate"
                shouldUnregister
                control={control}
                render={({ field }) => (
                  <EzDateInput
                    label="Data para Agendamento"
                    id={scheduleId}
                    className="max-w-[200px]"
                    {...field}
                    value={field.value ?? ''}
                  />
                )}
              />
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-center justify-end gap-3 w-full sm:w-auto sm:ml-auto">
          <EzButton
            type="button"
            variant="secondary"
            onClick={handleSubmit((values) => submitValues(values, true))}
            disabled={isSubmitting || blocked}
            label="Salvar e criar novo"
            className="w-full sm:w-auto"
          />
          <EzButton
            type="submit"
            variant="primary"
            disabled={isSubmitting || blocked}
            label={isSubmitting ? 'Enviando...' : 'Abrir chamado'}
            className="w-full sm:w-auto"
          />
        </div>
      </div>
    </EzForm>
  );
}

export default TicketForm;
