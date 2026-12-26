import { issueConflictMessage } from './GithubIssueDestination';
import { isAxiosError } from 'axios';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Settings2, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { EzButton, EzDialog, EzAlert, EzSpinner, EzTooltip } from '../ds';
import {
  DeliveryForm,
  TypeCatalog,
  type DevelopmentType,
} from './TechnicalDeliveryForms';

import {
  TechnicalDestination,
  type SavedDestination,
} from './TechnicalDestination';
interface Delivery {
  destination?: SavedDestination | null;
  id: string;
  typeName: string;
  repositoryName: string;
}
interface DeliveryList {
  destinationsEnabled?: boolean;
  organization: { id: string; name: string; acronym: string | null } | null;
  types: DevelopmentType[];
  deliveries: Delivery[];
  canManage: boolean;
  canConfigure: boolean;
}
export function useDeliveryList(ticketId: string, userId: string) {
  const endpoint = '/tickets/' + ticketId + '/technical-deliveries';
  return useQuery({
    queryKey: ['technical-deliveries', ticketId, userId],
    queryFn: async () => (await api.get<DeliveryList>(endpoint)).data,
    retry: false,
    gcTime: 0,
  });
}
export function TechnicalDeliveries({
  query,
  ticketId,
  userId,
}: {
  query: ReturnType<typeof useDeliveryList>;
  ticketId: string;
  userId: string;
}) {
  const endpoint = '/tickets/' + ticketId + '/technical-deliveries';
  const cache = useQueryClient();
  const [modal, setModal] = useState<'create' | 'catalog' | null>(null);
  const [removing, setRemoving] = useState<Delivery | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [failure, setFailure] = useState('');
  function close() {
    setModal(null);
  }
  function refreshLinks() {
    void cache.invalidateQueries({
      queryKey: ['tickets', ticketId, 'github-links', userId],
    });
  }
  function refresh() {
    refreshLinks();
    close();
    void cache.invalidateQueries({ queryKey: ['technical-deliveries'] });
  }
  async function remove() {
    if (!removing || deleting) return;
    setDeleting(true);
    setFailure('');
    try {
      await api.delete(endpoint + '/' + removing.id);
      refresh();
    } catch (error) {
      setFailure(removalFailure(error));
    } finally {
      setDeleting(false);
      setRemoving(null);
    }
  }
  if (query.isPending) return <EzSpinner label="Consultando entregas…" />;
  if (query.isError || !query.data?.types)
    return (
      <EzAlert
        variant="error"
        action={
          <EzButton
            label="Recarregar entregas"
            size="small"
            variant="secondary"
            className="text-brand-800"
            onClick={() => void query.refetch()}
          />
        }
      >
        Não foi possível consultar as entregas técnicas.
      </EzAlert>
    );
  const { organization, types, canManage, canConfigure } = query.data;
  const available = types.filter((type) => type.active);
  const acronym = organization?.acronym;
  const canAdd = canManage && !!acronym && available.length > 0;
  return (
    <section aria-label="Entregas técnicas" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <h2 className="text-base font-semibold">
            {organization?.name ?? 'Entregas técnicas'}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {canConfigure && (
            <EzButton
              label="Tipos"
              aria-label="Gerenciar tipos"
              title="Gerenciar tipos"
              size="small"
              variant="secondary"
              className="text-brand-800"
              leftIcon={Settings2}
              onClick={() => setModal('catalog')}
            />
          )}
          {canAdd && (
            <EzButton
              label="Nova entrega"
              size="small"
              leftIcon={Plus}
              onClick={() => setModal('create')}
            />
          )}
        </div>
      </div>
      {failure && (
        <EzAlert variant="error" onClose={() => setFailure('')}>
          {failure}
        </EzAlert>
      )}
      <DeliveryRows
        endpoint={endpoint}
        userId={userId}
        onResolved={refreshLinks}
        onLinked={() => {
          refreshLinks();
          void cache.invalidateQueries({
            queryKey: ['technical-deliveries', ticketId, userId],
          });
        }}
        listing={query.data}
        canAdd={canAdd}
        setRemoving={setRemoving}
      />
      {modal === 'create' && canAdd && (
        <DeliveryForm
          key={organization.id + acronym}
          types={available}
          acronym={acronym}
          endpoint={endpoint}
          close={close}
          refresh={refresh}
        />
      )}
      {modal === 'catalog' && canConfigure && (
        <TypeCatalog types={types} close={close} refresh={refresh} />
      )}
      {removing && canManage && (
        <EzDialog
          open
          title="Remover entrega?"
          message={
            'A entrega ' +
            removing.repositoryName +
            ' será removida do chamado. Os vínculos com o GitHub serão mantidos.'
          }
          confirmLabel="Remover"
          variant="danger"
          confirmLoading={deleting}
          lockWhileLoading
          onCancel={() => setRemoving(null)}
          onConfirm={() => void remove()}
        />
      )}
    </section>
  );
}

function DeliveryRows({
  endpoint,
  userId,
  listing,
  onResolved,
  onLinked,
  canAdd,
  setRemoving,
}: {
  endpoint: string;
  userId: string;
  listing: DeliveryList;
  onResolved: () => void;
  onLinked: () => void;
  canAdd: boolean;
  setRemoving: (item: Delivery) => void;
}) {
  const { organization, canManage, deliveries } = listing;
  const acronym = organization?.acronym;
  return (
    <>
      {canManage && !canAdd && (
        <p className="text-gray-700">
          {!organization
            ? 'Associe um cliente ao chamado para registrar uma entrega.'
            : !acronym
              ? 'Cadastre o acrônimo do cliente em Clientes para registrar uma entrega.'
              : 'Ative um tipo de desenvolvimento para registrar uma entrega.'}
        </p>
      )}
      {deliveries.length > 0 ? (
        <ul
          aria-label="Entregas do chamado"
          className="divide-y divide-gray-200 rounded-control border border-gray-200"
        >
          {deliveries.map((item) => (
            <li
              key={item.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-4 py-3"
            >
              <p className="font-semibold [overflow-wrap:anywhere]">
                {item.typeName}
              </p>
              {canManage && (
                <EzTooltip content="Remover entrega" position="left">
                  <EzButton
                    title="Remover entrega"
                    aria-label={'Remover entrega ' + item.repositoryName}
                    variant="tertiary"
                    size="small"
                    className="shrink-0 text-gray-600 hover:text-red-700"
                    leftIcon={Trash2}
                    onClick={() => setRemoving(item)}
                  />
                </EzTooltip>
              )}
              {!(listing.destinationsEnabled && canManage && acronym) && (
                <p className="col-span-full text-sm text-gray-600">
                  Nome sugerido ·{' '}
                  <code className="inline-block max-w-full [overflow-wrap:anywhere]">
                    {item.repositoryName}
                  </code>
                </p>
              )}
              {listing.destinationsEnabled && canManage && acronym && (
                <div className="col-span-full min-w-0">
                  <TechnicalDestination
                    key={JSON.stringify([
                      endpoint,
                      userId,
                      item.repositoryName,
                      organization?.id,
                      acronym,
                      item.destination,
                    ])}
                    path={endpoint + '/' + item.id + '/destination'}
                    userId={userId}
                    suggested={item.repositoryName}
                    saved={item.destination}
                    onResolved={onResolved}
                    onLinked={onLinked}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : canAdd ? (
        <p className="text-gray-600">
          Adicione uma entrega para cada tipo de desenvolvimento deste chamado.
        </p>
      ) : !canManage ? (
        <p>Sem entregas registradas.</p>
      ) : null}
    </>
  );
}

function removalFailure(error: unknown) {
  return isAxiosError(error) && error.response?.status === 409
    ? (issueConflictMessage(error) ??
        'Conclua o vínculo do repositório antes de remover a entrega.')
    : 'Não foi possível remover a entrega. Confira a lista e tente novamente.';
}
