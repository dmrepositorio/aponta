import type { Meta, StoryObj } from '@storybook/react-vite';
import { DashboardChatsTab } from './DashboardChatsTab';
import type { DashboardSummary } from './dashboardCommon';

const counts = {
  inProgress: 0,
  waitingResponse: 0,
  avgWaitMinutes: null,
  avgServiceMinutes: null,
};
const summary: DashboardSummary = {
  openCount: 87,
  closedCount: 0,
  byStatus: {},
  slaBreachedCount: 0,
  avgResolutionMinutes: null,
  myChats: counts,
  allChats: counts,
  chatsByDepartment: [
    'Suporte técnico',
    'Cobrança e negociação',
    'OperaçõesComNomeExtensoSemEspaçosParaConferirAQuebraDeLinha',
  ].map((department) => ({
    department,
    total: 0,
    inProgress: 0,
    waitingQueue: 0,
    waitingResponse: 0,
    avgWait: null,
    avgService: null,
  })),
  chatsByAgent: [
    { name: 'João Lima', group: 'Operação', status: null, inProgress: 0 },
    { name: 'Ana Costa', group: 'N2', status: null, inProgress: 0 },
    {
      name: 'Mariana dos Santos Oliveira',
      group: 'Equipe de atendimento especializado',
      status: null,
      inProgress: 0,
    },
  ],
};
export function ChatsExample() {
  return (
    <>
      <h2 className="sr-only" id="tab-chats">
        Chats
      </h2>
      <DashboardChatsTab
        summary={summary}
        panelProps={() => ({
          role: 'tabpanel',
          id: 'chats',
          'aria-labelledby': 'tab-chats',
        })}
      />
    </>
  );
}
export default {
  title: 'Painel/Chats',
  component: ChatsExample,
  excludeStories: ['ChatsExample'],
} satisfies Meta<typeof ChatsExample>;
export const Cadastros: StoryObj<typeof ChatsExample> = {};
