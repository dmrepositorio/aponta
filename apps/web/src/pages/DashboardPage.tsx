import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Headset, Monitor } from 'lucide-react';
import { useDashboardSummary } from '../hooks/useReports';
import { useAuthStore } from '../stores/authStore';
import {
  EzSpinner,
  EzTabs,
  EzActionsButton,
  EzAlert,
  EzButton,
  ezTabId,
  ezTabPanelId,
} from '../components/ds';
import { DashboardChatsTab } from '../components/dashboard/DashboardChatsTab';
import { DashboardHoursTab } from '../components/dashboard/DashboardHoursTab';
import { DashboardResourceTab } from '../components/dashboard/DashboardResourceTab';
import { DashboardTicketsTab } from '../components/dashboard/DashboardTicketsTab';
import {
  MAIN_TABS_PREFIX,
  toDateKey,
  type DashboardTab,
  type PieGrouping,
} from '../components/dashboard/dashboardCommon';

// Issue 670: a página guarda a aba, o agrupamento da pizza e as contas; cada aba e as peças
// dos cartões estão em apps/web/src/components/dashboard/.
export function DashboardPage() {
  const { data, isLoading, isError, isFetching, refetch } =
    useDashboardSummary();
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<string | number>('tickets');
  const [pieGrouping, setPieGrouping] = useState<PieGrouping>('byAssignee');

  const greetingName = useMemo(() => {
    // The token only carries `name` when the backend issues it; otherwise the e-mail prefix.
    if (user?.name) return user.name;
    const raw = user?.email ? user.email.split('@')[0] : 'Usuário';
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [user?.name, user?.email]);

  const panelProps = (tab: DashboardTab) => ({
    role: 'tabpanel' as const,
    id: ezTabPanelId(MAIN_TABS_PREFIX, tab),
    'aria-labelledby': ezTabId(MAIN_TABS_PREFIX, tab),
  });

  const tabsConfig = useMemo(
    () => [
      { id: 'tickets', label: 'Tickets' },
      { id: 'chats', label: 'Chats' },
      { id: 'recurso', label: 'Recurso' },
      { id: 'horas', label: 'Horas' },
    ],
    [],
  );

  const pieData = useMemo(() => {
    if (!data?.inProgressBreakdown) return [];
    return (data.inProgressBreakdown[pieGrouping] || []).filter(
      (i) => i.count > 0,
    );
  }, [data?.inProgressBreakdown, pieGrouping]);

  const monthlyDays = useMemo(
    () => data?.monthlyHours?.days || [],
    [data?.monthlyHours?.days],
  );
  const hoursTargetTotal = data?.monthlyHours?.targetHoursTotal ?? 0;
  const hoursLoggedTotal = data?.monthlyHours?.loggedHoursTotal ?? 0;
  const hoursRemainingTotal =
    data?.monthlyHours?.remainingHoursTotal ??
    Math.max(0, hoursTargetTotal - hoursLoggedTotal);

  const todayKey = toDateKey(new Date());
  const yesterdayKey = toDateKey(new Date(Date.now() - 86400000));
  const todayHours =
    monthlyDays.find((d) => d.date === todayKey)?.loggedHours ?? 0;
  const yesterdayHours =
    monthlyDays.find((d) => d.date === yesterdayKey)?.loggedHours ?? 0;

  const weekDays = useMemo(
    () => monthlyDays.filter((d) => d.date <= todayKey).slice(-7),
    [monthlyDays, todayKey],
  );

  const trend30d = data?.ticketsTrend30d || [];
  const byStatusTotal = Object.values(data?.byStatus ?? {}).reduce(
    (sum, count) => sum + count,
    0,
  );

  return (
    <div className="space-y-5">
      {/* Header: mascot icon + greeting, Modo TV, Ações — a plain row, not a bordered banner */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Headset className="w-5 h-5 text-gray-700" />
          <div>
            <h1 className="text-[18px] font-bold leading-tight text-gray-700">
              Painel
            </h1>
            <p className="text-[13px] text-gray-600">
              Bom te ver de volta, {greetingName}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="inline-flex h-[var(--control-height-md)] min-h-11 items-center gap-1.5 rounded-lg border border-dashed border-gray-200 px-3 text-[13px] font-medium text-gray-500 cursor-not-allowed lg:min-h-0"
          >
            <Monitor className="w-4 h-4" />
            Modo TV
            <span className="text-[12px] font-normal">· Em breve</span>
          </button>
          <EzActionsButton
            label="Ações"
            align="right"
            className="bg-brand-600 text-white border-brand-600 hover:bg-brand-700 h-[var(--control-height-md)] min-h-11 rounded-lg lg:min-h-0"
            actions={[
              {
                label: 'Novo chamado',
                onClick: () => navigate('/tickets/new'),
              },
            ]}
          />
        </div>
      </div>

      {/* Plain-text tab row, brand underline on the active tab */}
      {!isError && (
        <EzTabs
          tabs={tabsConfig}
          activeTab={activeTab}
          onChange={(tabId) => setActiveTab(tabId as DashboardTab)}
          variant="line"
          idPrefix={MAIN_TABS_PREFIX}
        />
      )}

      {isLoading && (
        <div className="flex justify-center p-12 bg-surface rounded-xl border border-gray-200">
          <EzSpinner label="Carregando métricas..." />
        </div>
      )}

      {isError && (
        <EzAlert
          variant="error"
          title="Falha ao carregar as métricas do dashboard"
          action={
            <EzButton
              variant="secondary"
              size="small"
              label="Tentar novamente"
              loading={isFetching}
              onClick={() => void refetch()}
            />
          }
        >
          As métricas não carregaram. Verifique a conexão e tente novamente.
        </EzAlert>
      )}

      {data && !isError && (
        <>
          {/* TAB: TICKETS */}
          {/*
            Top strip first (what needs action now), then two independent
            columns on lg (masonry-style: a short card is never stretched to
            match a tall one next to it). Below lg the columns dissolve
            (`contents`) and `order-*` sets the reading order: Prazos, CSAT,
            Tickets em andamento, 30 dias, Notificações.
          */}
          {activeTab === 'tickets' && (
            <DashboardTicketsTab
              summary={data}
              panelProps={panelProps}
              pieGrouping={pieGrouping}
              setPieGrouping={setPieGrouping}
              pieData={pieData}
              trend30d={trend30d}
              todayKey={todayKey}
              byStatusTotal={byStatusTotal}
            />
          )}

          {/* TAB: CHATS */}
          {activeTab === 'chats' && (
            <DashboardChatsTab summary={data} panelProps={panelProps} />
          )}

          {/* TAB: RECURSO */}
          {/* Two independent columns, same reasoning as the Tickets tab:
              each "Meus"/"Todos" pair hugs its own rating card below it
              instead of both columns being stretched to a shared row
              height. */}
          {activeTab === 'recurso' && (
            <DashboardResourceTab summary={data} panelProps={panelProps} />
          )}

          {/* TAB: HORAS — only the hours; the 30-day ticket chart and the notifications live in Tickets. */}
          {activeTab === 'horas' && (
            <DashboardHoursTab
              panelProps={panelProps}
              yesterdayHours={yesterdayHours}
              todayHours={todayHours}
              hoursLoggedTotal={hoursLoggedTotal}
              hoursRemainingTotal={hoursRemainingTotal}
              hoursTargetTotal={hoursTargetTotal}
              weekDays={weekDays}
              todayKey={todayKey}
            />
          )}
        </>
      )}
    </div>
  );
}

export default DashboardPage;
