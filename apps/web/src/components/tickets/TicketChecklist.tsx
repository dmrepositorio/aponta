import { useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../lib/api';
import { EzButton, EzCheck, EzDialog, EzTextInput } from '../ds';

export interface ChecklistItem {
  id: string;
  text: string;
  isCompleted: boolean;
}

export interface Checklist {
  id: string;
  title: string;
  items: ChecklistItem[];
}

export function TicketChecklist({ ticketId }: { ticketId: string }) {
  // Trocar de chamado descarta a confirmação e o rascunho do chamado anterior.
  return <ChecklistEditor key={ticketId} ticketId={ticketId} />;
}

function useChecklist(ticketId: string) {
  const queryClient = useQueryClient();
  const queryKey = ['tickets', ticketId, 'checklists'];
  const refreshChecklists = () => queryClient.invalidateQueries({ queryKey });
  const { data: checklists = [] } = useQuery({
    queryKey,
    queryFn: async () => {
      const res = await api.get<Checklist[]>(
        ['/tickets', ticketId, 'checklists'].join('/'),
      );
      return res.data;
    },
  });

  const createListMutation = useMutation({
    mutationFn: (title: string) =>
      api.post(['/tickets', ticketId, 'checklists'].join('/'), { title }),
    onSuccess: refreshChecklists,
  });

  const addItemMutation = useMutation({
    mutationFn: ({ listId, text }: { listId: string; text: string }) =>
      api.post(
        ['/tickets', ticketId, 'checklists', listId, 'items'].join('/'),
        { text },
      ),
    onSuccess: refreshChecklists,
  });

  const toggleItemMutation = useMutation({
    mutationFn: ({
      listId,
      itemId,
      isCompleted,
    }: {
      listId: string;
      itemId: string;
      isCompleted: boolean;
    }) =>
      api.patch(
        ['/tickets', ticketId, 'checklists', listId, 'items', itemId].join('/'),
        { isCompleted },
      ),
    onMutate: async ({ listId, itemId, isCompleted }) => {
      await queryClient.cancelQueries({
        queryKey,
      });
      const prev = queryClient.getQueryData<Checklist[]>(queryKey);
      queryClient.setQueryData<Checklist[]>(queryKey, (old) => {
        if (!old) return old;
        return old.map((list) => {
          if (list.id !== listId) return list;
          return {
            ...list,
            items: list.items.map((item) =>
              item.id === itemId ? { ...item, isCompleted } : item,
            ),
          };
        });
      });
      return { prev };
    },
    onError: (_, __, context) => {
      if (context?.prev) queryClient.setQueryData(queryKey, context.prev);
    },
    onSettled: refreshChecklists,
  });

  const deleteItemMutation = useMutation({
    mutationFn: ({ listId, itemId }: { listId: string; itemId: string }) =>
      api.delete(
        ['/tickets', ticketId, 'checklists', listId, 'items', itemId].join('/'),
      ),
    onSuccess: refreshChecklists,
  });
  return {
    checklists,
    createListMutation,
    addItemMutation,
    toggleItemMutation,
    deleteItemMutation,
  };
}

function EmptyChecklist({
  onCreate,
  loading,
}: {
  onCreate: () => void;
  loading: boolean;
}) {
  return (
    <section className="space-y-2 rounded-lg border border-gray-200 bg-gray-80 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-900">
          Validação (Checklist)
        </h2>
        <EzButton
          type="button"
          variant="secondary"
          size="small"
          leftIcon={Plus}
          loading={loading}
          onClick={onCreate}
        >
          Criar Lista Interna
        </EzButton>
      </div>
      <p className="text-sm text-gray-500">
        Nenhum protocolo ou tarefa vinculada a este chamado.
      </p>
    </section>
  );
}

function ChecklistEditor({ ticketId }: { ticketId: string }) {
  const {
    checklists,
    createListMutation,
    addItemMutation,
    toggleItemMutation,
    deleteItemMutation,
  } = useChecklist(ticketId);
  // A notificação de isPending pode chegar depois do próximo evento de teclado.
  const [removing, setRemoving] = useState(false);
  const newItemRef = useRef<HTMLInputElement>(null);
  const [removal, setRemoval] = useState<{
    listId: string;
    itemId: string;
    trigger: HTMLButtonElement;
  } | null>(null);
  const [newItemText, setNewItemText] = useState('');

  if (!checklists.length) {
    return (
      <EmptyChecklist
        loading={createListMutation.isPending}
        onCreate={() => createListMutation.mutate('Pré-resolução')}
      />
    );
  }

  // Render first checklist
  const checklist = checklists[0];
  const selectedItem =
    removal?.listId === checklist.id
      ? checklist.items.find((item) => item.id === removal.itemId)
      : undefined;

  return (
    <section className="space-y-4 rounded-lg border border-gray-200 bg-surface p-4">
      <h2 className="text-lg font-semibold text-gray-900">
        {checklist.title}{' '}
        <span className="text-sm font-normal text-gray-500">(Interno)</span>
      </h2>

      <ul className="space-y-1">
        {checklist.items.map((item) => (
          <li
            key={item.id}
            className="-mx-1 flex items-center justify-between rounded p-1 hover:bg-gray-80"
          >
            <div className="flex-1 truncate">
              <EzCheck
                id={`checklist-item-${item.id}`}
                label={item.text}
                checked={item.isCompleted}
                onChange={(e) =>
                  toggleItemMutation.mutate({
                    listId: checklist.id,
                    itemId: item.id,
                    isCompleted: e.target.checked,
                  })
                }
                labelClassName={
                  item.isCompleted ? 'line-through opacity-70' : undefined
                }
              />
            </div>
            <EzButton
              type="button"
              variant="tertiary"
              size="x-small"
              leftIcon={Trash2}
              onClick={(event) => {
                deleteItemMutation.reset();
                setRemoval({
                  listId: checklist.id,
                  itemId: item.id,
                  trigger: event.currentTarget,
                });
              }}
              className="shrink-0 !text-red-600"
              aria-label={`Remover ${item.text}`}
            />
          </li>
        ))}
      </ul>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newItemText.trim() || addItemMutation.isPending) return;
          addItemMutation.mutate({
            listId: checklist.id,
            text: newItemText.trim(),
          });
          setNewItemText('');
        }}
        className="flex items-end gap-2 pt-2"
      >
        <div className="flex-1">
          <EzTextInput
            ref={newItemRef}
            id="new-checklist-item"
            aria-label="Nova tarefa"
            placeholder="Adicionar tarefa pendente..."
            value={newItemText}
            onChange={(e) => setNewItemText(e.target.value)}
          />
        </div>
        <EzButton
          type="submit"
          size="small"
          leftIcon={Plus}
          loading={addItemMutation.isPending}
          disabled={!newItemText.trim()}
          aria-label="Adicionar item"
        />
      </form>

      {selectedItem && removal && (
        <EzDialog
          open
          variant="danger"
          title="Remover tarefa?"
          message={`A tarefa “${selectedItem.text}” será removida da lista interna.`}
          confirmLabel="Remover"
          lockWhileLoading
          confirmLoading={removing}
          onCancel={() => {
            setRemoval(null);
            removal.trigger.focus();
          }}
          onConfirm={() => {
            if (!removing) {
              setRemoving(true);
              deleteItemMutation.mutate(
                {
                  listId: checklist.id,
                  itemId: selectedItem.id,
                },
                {
                  onSettled: () => setRemoving(false),
                  onSuccess: () => {
                    setRemoval(null);
                    newItemRef.current?.focus();
                  },
                },
              );
            }
          }}
        >
          {deleteItemMutation.isError && (
            <p role="alert" className="mt-2 text-red-700">
              Não foi possível remover a tarefa. Tente novamente.
            </p>
          )}
        </EzDialog>
      )}
    </section>
  );
}
