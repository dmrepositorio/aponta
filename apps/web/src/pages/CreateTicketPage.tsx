import {
  keepPreviousData,
  useMutation,
  useQueryClient,
  useQuery,
} from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useEscapeLayer } from '../hooks/useEscapeLayer';
import { ArrowLeft, FileText } from 'lucide-react';
import { api } from '../lib/api';
import { attachmentRefusalWarning } from '../lib/attachmentRefusal';
import { useCommercialOrganizationChoice } from '../hooks/useCommercialOrganizationChoice';
import { useAuthStore } from '../stores/authStore';
import type { Ticket, TicketPriority } from '../hooks/useTickets';
import type { TicketFormValues } from '../components/tickets/TicketForm';
import { TicketForm } from '../components/tickets/TicketForm';
import {
  EzCardItem,
  EzAlert,
  EzButton,
  EzDialog,
  EzSearch,
  EzSpinner,
  EzToast,
} from '../components/ds';

export interface CatalogItem {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  defaultServiceDeskId: string;
  defaultPriority: TicketPriority;
}

export interface CatalogCategory {
  id: string;
  name: string;
  description: string | null;
  items: CatalogItem[];
}

const SAVED_TOAST_MS = 5000;

const GENERIC_SUBMIT_ERROR =
  'Falha ao criar o chamado. Verifique os dados e tente novamente.';

/** Texto de erro da API (`response.data.message`, string ou lista do class-validator), se houver. */
function apiErrorMessage(error: unknown): string | null {
  const message = (
    error as { response?: { data?: { message?: unknown } } } | null
  )?.response?.data?.message;
  if (Array.isArray(message)) {
    const joined = message
      .filter(
        (item): item is string => typeof item === 'string' && !!item.trim(),
      )
      .join('; ');
    return joined || null;
  }
  return typeof message === 'string' && message.trim() ? message : null;
}

export function CreateTicketPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [selectedCatalogItem, setSelectedCatalogItem] =
    useState<CatalogItem | null>(null);
  // "Salvar e criar novo": trocar a key remonta o TicketForm (campos, anexos e erros voltam ao
  // inicial). Catálogo e Cliente vivem aqui na página, então sobrevivem ao remontar.
  const [formKey, setFormKey] = useState(0);
  const [savedNotice, setSavedNotice] = useState(false);
  // Formulário com alterações não enviadas: sair dele (Esc ou Voltar) pede confirmação.
  const [formDirty, setFormDirty] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  // Trava síncrona: isPending só muda no próximo render e dois cliques cabem antes dele.
  const submittingRef = useRef(false);

  const currentUser = useAuthStore((state) => state.user);
  const isClientBase =
    currentUser?.role === 'CLIENT' || currentUser?.role === 'CLIENT_MASTER';
  const [organizationId, setOrganizationId] = useState('');
  const commercialChoice = useCommercialOrganizationChoice();
  // Cliente que a API recusou como empresa comercial; enquanto houver, o erro oferece a saída.
  const [refusedOrganizationId, setRefusedOrganizationId] = useState('');

  const { data: organizations = [] } = useQuery({
    queryKey: ['organizations', { active: true }],
    queryFn: async () => {
      const { data } = await api.get<{ id: string; name: string }[]>(
        '/organizations',
        { params: { active: true } },
      );
      return data;
    },
    enabled: !isClientBase,
  });

  const {
    data: catalog = [],
    isPending: catalogLoading,
    isFetching: catalogFetching,
    isError: catalogError,
  } = useQuery({
    queryKey: ['catalog', organizationId],
    queryFn: async () => {
      const res = await api.get<CatalogCategory[]>('/catalog', {
        params: organizationId ? { organizationId } : undefined,
      });
      return res.data;
    },
    // Trocar o Cliente mantém a lista anterior na tela até a nova chegar, sem remontar o seletor.
    placeholderData: keepPreviousData,
    // Falha do catálogo cai no formulário em branco; retentativas só prolongariam o spinner.
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: async (values: TicketFormValues & { saveAndNew?: boolean }) => {
      // O POST aceita apenas os campos do CreateTicketDto. O ValidationPipe rejeita
      // campos extras, inclusive os de cliente, solicitante, seguidores e agendamento.
      // Após a criação, o vínculo usa PATCH /tickets/:id/parent com o protocolo
      // escolhido e cada arquivo segue por POST /tickets/:id/attachments.
      const payload: {
        catalogItemId?: string;
        semCatalogo?: boolean;
        title: string;
        description: string;
        serviceDeskId: string;
        priority?: TicketPriority;
        attachmentCount?: number;
        commercialOrganizationId?: string;
      } = {
        title: values.title,
        description: values.description,
        serviceDeskId: values.serviceDeskId,
        priority: values.priority,
        attachmentCount: values.attachments?.length ?? 0,
        commercialOrganizationId: commercialChoice.commercialOrganizationFor(
          values.organizationId,
        ),
      };
      if (selectedCatalogItem && selectedCatalogItem.id !== 'custom') {
        payload.catalogItemId = selectedCatalogItem.id;
        payload.serviceDeskId = selectedCatalogItem.defaultServiceDeskId;
        payload.priority = selectedCatalogItem.defaultPriority;
      } else {
        payload.semCatalogo = true;
      }
      const { data } = await api.post<Ticket>('/tickets', payload);

      // Só o POST acima pode falhar a mutação: depois dele o chamado já existe, e reenviar o
      // formulário o duplicaria. Pai e anexos rodam em allSettled e a falha vira aviso por etapa.
      const steps: {
        warning: (error: unknown) => string;
        run: () => Promise<unknown>;
      }[] = [];
      if (values.parentProtocol) {
        steps.push({
          warning: () => 'O chamado não foi vinculado ao ticket pai.',
          run: () =>
            api.patch(`/tickets/${data.id}/parent`, {
              parentProtocol: values.parentProtocol,
            }),
        });
      }
      for (const file of values.attachments ?? []) {
        steps.push({
          warning: (error) => attachmentRefusalWarning(file.name, error),
          run: () => {
            const form = new FormData();
            form.append('file', file);
            return api.post(`/tickets/${data.id}/attachments`, form, {
              headers: { 'Content-Type': 'multipart/form-data' },
            });
          },
        });
      }
      const results = await Promise.allSettled(steps.map((step) => step.run()));
      const warnings = results.flatMap((result, index) =>
        result.status === 'rejected'
          ? [steps[index].warning(result.reason)]
          : [],
      );

      return { ticket: data, warnings };
    },
    onSuccess: ({ ticket: data, warnings }, values) => {
      void queryClient.invalidateQueries({ queryKey: ['tickets'] });
      if (warnings.length > 0) {
        // Também em "Salvar e criar novo": o aviso só existe no detalhe do chamado criado.
        navigate(`/tickets/${data.id}`, {
          state: { createWarnings: warnings },
        });
        return;
      }
      if (values.saveAndNew) {
        setFormKey((key) => key + 1);
        setSavedNotice(true);
        return;
      }
      navigate(`/tickets/${data.id}`);
    },
    onSettled: () => {
      submittingRef.current = false;
    },
    onError: (error, values) => {
      const message = apiErrorMessage(error) ?? GENERIC_SUBMIT_ERROR;
      setSubmitError(message);
      if (message.includes('empresa comercial'))
        setRefusedOrganizationId(values.organizationId ?? '');
    },
  });

  useEffect(() => {
    if (!savedNotice) return;
    const timer = setTimeout(() => setSavedNotice(false), SAVED_TOAST_MS);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  const formPanel = useRef<HTMLDivElement>(null);
  const titleInput = () =>
    formPanel.current?.querySelector<HTMLInputElement>('#ticket-title');

  // Depois de "Salvar e criar novo" o foco volta ao título (desabilitado quando o serviço do
  // catálogo o fixa; nesse caso o foco fica onde está).
  useEffect(() => {
    if (formKey > 0) titleInput()?.focus();
  }, [formKey]);

  // Com Cliente escolhido a tela fica no catálogo mesmo vazia (estado vazio + botão em branco).
  const showCatalog = catalog.length > 0 || !!organizationId;
  const leaveForm = () => {
    setConfirmDiscard(false);
    setFormDirty(false);
    setSelectedCatalogItem(null);
  };
  // Esc e Voltar compartilham a regra: formulário alterado pede confirmação antes de descartar.
  const requestLeaveForm = () => {
    // Esc pode chegar antes de onDirtyChange. O título fixo do catálogo não é um rascunho.
    const title = titleInput();
    if (formDirty || (title?.value && !title.readOnly)) setConfirmDiscard(true);
    else leaveForm();
  };
  useEscapeLayer(
    requestLeaveForm,
    showCatalog && !!selectedCatalogItem,
    'page',
  );

  const catalogUnavailable = catalogError && (
    <EzAlert variant="warning">
      Catálogo indisponível; abra um chamado em branco
    </EzAlert>
  );

  if (catalogLoading) {
    return (
      <div className="space-y-4 pt-4">
        <h1 className="text-[20px] font-semibold text-gray-900">
          Novo chamado
        </h1>
        <EzSpinner label="Carregando catálogo…" />
      </div>
    );
  }

  if (showCatalog && !selectedCatalogItem) {
    const categories = catalog.filter((category) => category.items.length > 0);
    return (
      <div className="space-y-6 pt-4">
        <div
          data-testid="catalog-header"
          className="flex flex-wrap items-start justify-between gap-3"
        >
          <div className="min-w-[16rem] flex-1 space-y-1">
            <h1 className="text-[20px] font-semibold text-gray-900">
              Catálogo de Serviços
            </h1>
            <p className="text-gray-500 text-sm">
              Selecione o tipo de solicitação abaixo para direcionamentos
              automáticos.
            </p>
          </div>
          <EzButton
            variant="tertiary"
            className="h-auto max-w-full whitespace-normal py-2 text-left"
            onClick={() =>
              setSelectedCatalogItem({
                id: 'custom',
                title: 'Outra Solicitação',
                description: '',
                icon: null,
                defaultServiceDeskId: '',
                defaultPriority: 'MEDIUM',
              })
            }
            label="Meu problema não está catalogado (abrir chamado em branco)"
          />
        </div>

        {!isClientBase && (
          <div className="max-w-sm">
            <EzSearch
              id="catalog-organization"
              label="Cliente"
              placeholder="Buscar cliente…"
              autoComplete="off"
              options={organizations.map((org) => ({
                label: org.name,
                value: org.id,
              }))}
              value={organizationId || null}
              onChange={(value) =>
                setOrganizationId(value ? String(value) : '')
              }
            />
          </div>
        )}

        {catalogUnavailable}

        <div aria-live="polite" aria-busy={catalogFetching}>
          {categories.length === 0 ? (
            catalogError ? null : (
              <p className="text-sm text-gray-500">
                {organizationId
                  ? 'Nenhum serviço do catálogo para este Cliente.'
                  : 'Nenhum serviço disponível no catálogo.'}
              </p>
            )
          ) : (
            <div
              data-testid="catalog-columns"
              className="columns-1 gap-4 sm:columns-2 md:columns-3 xl:columns-4"
            >
              {categories.map((category) => (
                <EzCardItem
                  key={category.id}
                  role="region"
                  aria-labelledby={`catalog-category-${category.id}`}
                  className="mb-4 break-inside-avoid p-4"
                >
                  <h2
                    id={`catalog-category-${category.id}`}
                    className="mb-2 break-words text-[16px] font-semibold text-gray-900"
                  >
                    {category.name}
                  </h2>
                  <ul className="space-y-1">
                    {category.items.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedCatalogItem(item)}
                          className="w-full cursor-pointer rounded-card p-2 text-left hover:bg-gray-100 ez-focus"
                        >
                          <span className="block break-words font-medium text-brand-600">
                            {item.icon ? (
                              <span aria-hidden="true">{item.icon}</span>
                            ) : (
                              <FileText
                                aria-hidden="true"
                                className="mr-1 inline h-4 w-4 align-[-2px]"
                              />
                            )}{' '}
                            {item.title}
                          </span>
                          {item.description && (
                            <span className="mt-1 block break-words text-xs text-gray-500 line-clamp-3">
                              {item.description}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </EzCardItem>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div ref={formPanel} className="space-y-4 pt-4">
      <div className="flex items-center gap-3">
        {showCatalog && (
          <EzButton
            variant="tertiary"
            size="small"
            leftIcon={ArrowLeft}
            onClick={requestLeaveForm}
            aria-label="Voltar para o catálogo"
          />
        )}
        <h1 className="text-[20px] font-semibold text-gray-900">
          Abrir Chamado
        </h1>
      </div>

      {selectedCatalogItem && selectedCatalogItem.id !== 'custom' && (
        <EzAlert variant="info" className="mb-4">
          <span className="font-bold">Serviço Selecionado:</span>{' '}
          {selectedCatalogItem.icon && (
            <span aria-hidden="true">{selectedCatalogItem.icon} </span>
          )}
          {selectedCatalogItem.title}
        </EzAlert>
      )}

      {!selectedCatalogItem && catalogUnavailable}

      <TicketForm
        key={formKey}
        catalogOverride={
          selectedCatalogItem?.id === 'custom' ? undefined : selectedCatalogItem
        }
        lockedOrganizationId={organizationId || undefined}
        organizationHint={commercialChoice.hintFor}
        submitErrorAction={
          refusedOrganizationId && (
            <EzButton
              type="button"
              variant="tertiary"
              size="small"
              label="Abrir sem definir a empresa comercial"
              onClick={() => {
                // Só registra a decisão; quem envia de novo é a pessoa.
                commercialChoice.declineOrganization(refusedOrganizationId);
                setRefusedOrganizationId('');
                setSubmitError(null);
              }}
            />
          )
        }
        onSubmit={(values) => {
          if (submittingRef.current) return;
          setRefusedOrganizationId('');
          if (commercialChoice.isUndecided && values.organizationId) {
            setSubmitError(
              'Suas permissões ainda estão carregando. Tente de novo em instantes.',
            );
            return;
          }
          submittingRef.current = true;
          setSubmitError(null);
          setSavedNotice(false);
          mutation.mutate(values);
        }}
        isSubmitting={mutation.isPending}
        submitError={submitError}
        onDirtyChange={setFormDirty}
      />

      <EzDialog
        open={confirmDiscard}
        variant="danger"
        title="Descartar alterações?"
        message="Há alterações não salvas. Se voltar agora, elas serão perdidas."
        confirmLabel="Descartar"
        cancelLabel="Continuar editando"
        onConfirm={leaveForm}
        onCancel={() => setConfirmDiscard(false)}
      />

      {savedNotice && (
        <div className="pointer-events-none fixed right-4 top-4 z-40 w-[calc(100%-2rem)] max-w-sm">
          <div>
            <EzToast
              variant="success"
              title="Chamado criado."
              onClose={() => setSavedNotice(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default CreateTicketPage;
