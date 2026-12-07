// D6a: fila de avatares (clique alterna filtro por agente, multi) (issue 668).
import { EzAvatar } from '../ds';
import { cn } from '../ds/utils';

export function TicketKanbanAgentAvatars({
  presentAgents,
  selectedAgentIds,
  toggleAgentFilter,
}: {
  presentAgents: { id: string; name: string }[];
  selectedAgentIds: Set<string>;
  toggleAgentFilter: (agentId: string) => void;
}) {
  return (
    <div
      className="flex flex-wrap items-center -space-x-1.5"
      role="group"
      aria-label="Filtrar por responsável"
    >
      {presentAgents.map((agent) => (
        <button
          key={agent.id}
          type="button"
          aria-label={`Filtrar por ${agent.name}`}
          aria-pressed={selectedAgentIds.has(agent.id)}
          onClick={() => toggleAgentFilter(agent.id)}
          className={cn(
            'rounded-full ring-2 ring-white transition-transform hover:z-10 hover:scale-110 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-brand-600',
            selectedAgentIds.has(agent.id) && 'ring-brand-500',
          )}
        >
          <EzAvatar name={agent.name} size={28} />
        </button>
      ))}
    </div>
  );
}
