import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { SortState } from './ReportsSortableTable';
import { ReportsWorkloadTab } from './ReportsWorkloadTab';

export function WorkloadExample() {
  const [sort, setSort] = useState<SortState>(null);
  return (
    <ReportsWorkloadTab
      workloadQ={{
        data: [
          { agentId: 'demo-1', agentName: 'Zélia Santos', totalMinutes: 1535 },
          { agentId: 'demo-2', agentName: 'Alice Souza', totalMinutes: 450 },
          { agentId: 'demo-3', agentName: 'Zélia Costa', totalMinutes: 61 },
          {
            agentId: 'demo-4',
            agentName:
              'AtendenteComNomeMuitoLongoSemEspacosParaTestarQuebraDeLinhaNoCelular',
            totalMinutes: 25,
          },
          { agentId: 'demo-5', agentName: 'Marcelo Silva', totalMinutes: 0 },
        ],
        isLoading: false,
        isFetching: false,
        isError: false,
        error: null,
        refetch: () => undefined,
      }}
      workloadSort={sort}
      setWorkloadSort={setSort}
    />
  );
}

export default {
  title: 'Relatórios/Carga de Trabalho',
  component: WorkloadExample,
  excludeStories: ['WorkloadExample'],
} satisfies Meta<typeof WorkloadExample>;
export const PorAtendente: StoryObj<typeof WorkloadExample> = {};
