import { useState, useMemo, useEffect, useRef } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { useAuthStore } from '../stores/authStore';
import {
  useEffectivePermissions,
  useHasPermission,
} from '../hooks/usePermissions';
import {
  Appointment,
  AppointmentType,
  useAppointments,
} from '../hooks/useAppointments';
import { AppointmentModal } from '../components/schedule/AppointmentModal';
import { CompromissoDetailModal } from '../components/schedule/CompromissoDetailModal';
import { EzAlert, EzButton, EzPageLayout, EzSpinner } from '../components/ds';
import {
  ATTENDANT_COLORS,
  GRID_START_HOUR,
  HOURS,
  TODAY_SCROLL_MARGIN_HOURS,
  formatDateKey,
  positionAppointmentsByDay,
} from '../components/schedule/scheduleCommon';
import { ScheduleAttendantsCard } from '../components/schedule/ScheduleAttendantsCard';
import { ScheduleCalendarToolbar } from '../components/schedule/ScheduleCalendarToolbar';
import { ScheduleHeader } from '../components/schedule/ScheduleHeader';
import { ScheduleListView } from '../components/schedule/ScheduleListView';
import { ScheduleMonthView } from '../components/schedule/ScheduleMonthView';
import { ScheduleTimeGrid } from '../components/schedule/ScheduleTimeGrid';
import { ScheduleTypeFilterCard } from '../components/schedule/ScheduleTypeFilterCard';
import { useSchedulePeriod } from '../components/schedule/useSchedulePeriod';

// Issue 672: a página guarda o estado, a consulta, os filtros e os tratadores; período, layout,
// barra, cards, grade e vistas estão em apps/web/src/components/schedule/.
export function SchedulePage() {
  const user = useAuthStore((state) => state.user);
  // #556 Lote 4c: com a flag ligada, usa MANAGE_SERVICE_DESKS para habilitar a query de atendentes.
  const canManageServiceDesks = useHasPermission('MANAGE_SERVICE_DESKS');
  const { data: effectivePermissions } = useEffectivePermissions();

  // Selected date anchor (defaults to current date)
  const [currentDate, setCurrentDate] = useState(() => new Date());
  // Abaixo de lg a grade semanal não cabe: abre em Dia e os filtros viram painel recolhível.
  const isNarrow = useMediaQuery('(max-width: 1023px)');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'mes' | 'semana' | 'dia' | 'lista'>(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(max-width: 1023px)').matches
        ? 'dia'
        : 'semana',
  );

  // Filter types toggles (TiFlux "Filtrar" panel)
  const [showAgenda, setShowAgenda] = useState(true);
  const [showFerias, setShowFerias] = useState(true);
  const [showAusencias, setShowAusencias] = useState(true);

  // Filtro de atendente do ADMIN (vai para a API; a autorização segue no backend)
  const [filterUserId, setFilterUserId] = useState<string>('');

  // Atendentes checkboxes (selected attendant IDs)
  const [selectedAttendantIds, setSelectedAttendantIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectAllAttendants, setSelectAllAttendants] = useState(true);

  const gridBodyRef = useRef<HTMLDivElement>(null);

  // Roving tabindex das células de hora (Semana/Dia): só uma célula entra na ordem de Tab
  // (evita 168 paradas na Semana); as setas movem o foco dentro do grid.
  const [activeSlot, setActiveSlot] = useState<{
    dateStr: string;
    hour: number;
  } | null>(null);
  const slotRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedAppointment, setSelectedAppointment] =
    useState<Appointment | null>(null);
  const [modalInitialDate, setModalInitialDate] = useState<string | null>(null);
  const [modalInitialType, setModalInitialType] =
    useState<AppointmentType>('AGENDA');

  const { monthWeeks, visibleDays, visibleRange, headerPeriodTitle } =
    useSchedulePeriod(currentDate, viewMode);

  // Query appointments for the currently visible range (day/week/month)
  const queryFilters = useMemo(() => {
    return {
      startTime: visibleRange.startISO,
      endTime: visibleRange.endISO,
      userId: filterUserId || undefined,
    };
  }, [visibleRange, filterUserId]);

  const {
    appointments,
    isLoading,
    isError,
    refetch,
    createMutation,
    updateMutation,
    removeMutation,
  } = useAppointments(queryFilters);

  // A grade só existe depois da carga e em Semana/Dia: ao (re)aparecer, rola para o horário comercial em vez da meia-noite.
  useEffect(() => {
    if (gridBodyRef.current) {
      gridBodyRef.current.scrollTop = Math.max((6 - GRID_START_HOUR) * 56, 0);
    }
  }, [isLoading, isError, viewMode]);

  // Extract unique attendants from appointments & logged user
  const attendantsList = useMemo(() => {
    const map = new Map<string, { id: string; name: string; email: string }>();
    if (user?.sub) {
      map.set(user.sub, {
        id: user.sub,
        name: user.email?.split('@')[0] || 'Usuário Atual',
        email: user.email || '',
      });
    }
    for (const app of appointments) {
      if (app.user?.id) {
        map.set(app.user.id, {
          id: app.user.id,
          name: app.user.name,
          email: app.user.email,
        });
      }
    }
    return Array.from(map.values());
  }, [appointments, user]);

  // Lista de atendentes para o filtro do ADMIN: GET /users/agents (autorização no backend).
  const { data: agentOptions } = useQuery({
    queryKey: ['agents', 'schedule-filter'],
    queryFn: async () =>
      (await api.get<{ id: string; name: string }[]>('/users/agents')).data,
    enabled: canManageServiceDesks,
  });
  const agentSelectOptions = Array.isArray(agentOptions) ? agentOptions : [];

  // Color map for attendants
  const attendantColorMap = useMemo(() => {
    const map = new Map<string, string>();
    attendantsList.forEach((att, idx) => {
      map.set(att.id, ATTENDANT_COLORS[idx % ATTENDANT_COLORS.length]);
    });
    return map;
  }, [attendantsList]);

  // Filter appointments by panel selections
  const filteredAppointments = useMemo(() => {
    return appointments.filter((app) => {
      // Type filter
      if (app.type === 'AGENDA' && !showAgenda) return false;
      if (app.type === 'VACATION' && !showFerias) return false;
      if (app.type === 'ABSENCE' && !showAusencias) return false;

      // Attendant filter
      if (
        !selectAllAttendants &&
        app.userId &&
        !selectedAttendantIds.has(app.userId)
      ) {
        return false;
      }
      return true;
    });
  }, [
    appointments,
    showAgenda,
    showFerias,
    showAusencias,
    selectAllAttendants,
    selectedAttendantIds,
  ]);

  // Layout algorithm: Calculate vertical position and horizontal overlap per day
  const appointmentsByDay = useMemo(
    () => positionAppointmentsByDay(filteredAppointments, visibleDays),
    [filteredAppointments, visibleDays],
  );

  const handleToday = () => {
    const today = new Date();
    setCurrentDate(today);
    // Rola até a hora atual com uma folga de TODAY_SCROLL_MARGIN_HOURS para ver o que vem antes.
    if (gridBodyRef.current) {
      const hour = today.getHours() + today.getMinutes() / 60;
      gridBodyRef.current.scrollTop = Math.max(
        (hour - TODAY_SCROLL_MARGIN_HOURS - GRID_START_HOUR) * 56,
        0,
      );
    }
  };

  // Célula de hora que concentra o Tab: a última focada, se ainda visível; senão 08:00 do 1º dia.
  const visibleDateKeys = visibleDays.map(formatDateKey);
  const tabStopSlot =
    activeSlot && visibleDateKeys.includes(activeSlot.dateStr)
      ? activeSlot
      : { dateStr: visibleDateKeys[0], hour: 8 };

  const handleSlotKeyDown = (
    e: React.KeyboardEvent,
    dateStr: string,
    hour: number,
  ) => {
    const dayIdx = visibleDateKeys.indexOf(dateStr);
    let nextDay = dayIdx;
    let nextHour = hour;
    switch (e.key) {
      case 'ArrowUp':
        nextHour = hour - 1;
        break;
      case 'ArrowDown':
        nextHour = hour + 1;
        break;
      case 'ArrowLeft':
        nextDay = dayIdx - 1;
        break;
      case 'ArrowRight':
        nextDay = dayIdx + 1;
        break;
      case 'Home':
        nextHour = HOURS[0];
        break;
      case 'End':
        nextHour = HOURS[HOURS.length - 1];
        break;
      default:
        return;
    }
    e.preventDefault();
    const target = slotRefs.current.get(
      `${visibleDateKeys[nextDay]}|${nextHour}`,
    );
    if (target) target.focus();
  };

  // Open creation modal
  const handleOpenCreate = (
    dateStr?: string,
    hour?: number,
    type: AppointmentType = 'AGENDA',
  ) => {
    setSelectedAppointment(null);
    setModalInitialDate(dateStr || null);
    setModalInitialType(type);
    setIsCreateModalOpen(true);
  };

  // Open detail modal (TiFlux card popover)
  const handleOpenDetail = (app: Appointment) => {
    setSelectedAppointment(app);
    setIsDetailModalOpen(true);
  };

  // Switch from detail modal to edit modal
  const handleEditFromDetail = (app: Appointment) => {
    setSelectedAppointment(app);
    setIsDetailModalOpen(false);
    setIsCreateModalOpen(true);
  };

  // Mesma regra da API, que exige CREATE_TICKET_SCHEDULING: o Cliente Master só consulta (#895).
  const canCreate = effectivePermissions?.isRbacPermissionOnly
    ? effectivePermissions.permissions.includes('CREATE_TICKET_SCHEDULING')
    : user?.role !== 'CLIENT' && user?.role !== 'CLIENT_MASTER';
  // #556 Lote 4c: isAdmin controla o seletor de atendente no card (acesso de escrita/filtro),
  // então usa canManageServiceDesks: com a flag ligada, só quem tem MANAGE_SERVICE_DESKS vê o filtro;
  // com a flag desligada, useHasPermission retorna true para ADMIN (bypass preservado).
  const isAdmin = canManageServiceDesks;

  // Current time line calculation
  const now = new Date();
  const currentHour = now.getHours() + now.getMinutes() / 60;
  const currentTimeTop = (currentHour - GRID_START_HOUR) * 56;
  const todayDateStr = formatDateKey(now);

  return (
    <EzPageLayout
      header={
        <ScheduleHeader
          canCreate={canCreate}
          handleOpenCreate={handleOpenCreate}
        />
      }
    >
      <div className="flex flex-col lg:flex-row gap-4 items-start w-full py-2">
        {isNarrow && (
          <button
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="schedule-filters"
            onClick={() => setFiltersOpen((open) => !open)}
            className="px-3 h-11 text-xs font-semibold rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 ez-focus"
          >
            Filtros
          </button>
        )}
        {/* ============================================================== */}
        {/* LEFT SIDEBAR: TiFlux Filter Panels */}
        {/* ============================================================== */}
        {(!isNarrow || filtersOpen) && (
          <aside
            id="schedule-filters"
            className="w-full lg:w-[230px] shrink-0 space-y-3.5"
          >
            {/* Card 2: Filtrar */}
            <ScheduleTypeFilterCard
              showAgenda={showAgenda}
              setShowAgenda={setShowAgenda}
              showFerias={showFerias}
              setShowFerias={setShowFerias}
              showAusencias={showAusencias}
              setShowAusencias={setShowAusencias}
            />

            {/* Card 3: Atendentes */}
            <ScheduleAttendantsCard
              selectAllAttendants={selectAllAttendants}
              setSelectAllAttendants={setSelectAllAttendants}
              selectedAttendantIds={selectedAttendantIds}
              setSelectedAttendantIds={setSelectedAttendantIds}
              attendantsList={attendantsList}
              isAdmin={isAdmin}
              filterUserId={filterUserId}
              setFilterUserId={setFilterUserId}
              agentSelectOptions={agentSelectOptions}
              attendantColorMap={attendantColorMap}
            />
          </aside>
        )}

        {/* ============================================================== */}
        {/* MAIN CALENDAR AREA: TiFlux Weekly Time-Grid */}
        {/* ============================================================== */}
        <main className="w-full lg:w-auto flex-1 min-w-0 bg-white border border-gray-200 rounded-[12px] shadow-2xs overflow-hidden flex flex-col">
          {/* Calendar Navigation Toolbar */}
          <ScheduleCalendarToolbar
            currentDate={currentDate}
            setCurrentDate={setCurrentDate}
            viewMode={viewMode}
            setViewMode={setViewMode}
            handleToday={handleToday}
            headerPeriodTitle={headerPeriodTitle}
          />

          {/* Time-Grid Content */}
          {isLoading ? (
            <div className="flex items-center justify-center h-96">
              <EzSpinner size={32} label="Carregando agenda" />
            </div>
          ) : isError ? (
            <div className="p-4">
              <EzAlert
                variant="error"
                title="Não foi possível carregar a agenda"
                action={
                  <EzButton
                    variant="secondary"
                    size="small"
                    label="Tentar novamente"
                    onClick={() => void refetch()}
                  />
                }
              >
                A consulta de compromissos falhou. Tente novamente em instantes.
              </EzAlert>
            </div>
          ) : viewMode === 'mes' ? (
            <ScheduleMonthView
              monthWeeks={monthWeeks}
              currentDate={currentDate}
              todayDateStr={todayDateStr}
              appointments={filteredAppointments}
              onSelectDay={(day) => {
                setCurrentDate(day);
                setViewMode('dia');
              }}
              onSelectAppointment={handleOpenDetail}
            />
          ) : viewMode === 'lista' ? (
            <ScheduleListView
              appointments={filteredAppointments}
              onSelectAppointment={handleOpenDetail}
              onCreate={canCreate ? () => handleOpenCreate() : undefined}
            />
          ) : (
            <div className="overflow-x-auto flex-1 flex flex-col">
              <div
                ref={gridBodyRef}
                className={`${viewMode === 'dia' ? '' : 'min-w-[800px] '}flex flex-col flex-1 overflow-y-auto max-h-[640px]`}
              >
                <ScheduleTimeGrid
                  visibleDays={visibleDays}
                  now={now}
                  todayDateStr={todayDateStr}
                  appointmentsByDay={appointmentsByDay}
                  canCreate={canCreate}
                  tabStopSlot={tabStopSlot}
                  slotRefs={slotRefs}
                  setActiveSlot={setActiveSlot}
                  handleSlotKeyDown={handleSlotKeyDown}
                  handleOpenCreate={handleOpenCreate}
                  currentTimeTop={currentTimeTop}
                  handleOpenDetail={handleOpenDetail}
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Compromisso Detail Modal (TiFlux screenshot 2 parity) */}
      <CompromissoDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        appointment={selectedAppointment}
        canEdit={canCreate}
        onEdit={handleEditFromDetail}
        onDelete={async (id) => {
          await removeMutation.mutateAsync(id);
        }}
      />

      {/* Appointment Create/Edit Modal */}
      <AppointmentModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        appointment={selectedAppointment}
        initialDate={modalInitialDate}
        initialType={modalInitialType}
        canEdit={canCreate}
        onSave={async (data) => {
          if ('id' in data) {
            await updateMutation.mutateAsync(data);
          } else {
            await createMutation.mutateAsync(data);
          }
        }}
        onDelete={async (id) => {
          await removeMutation.mutateAsync(id);
        }}
      />
    </EzPageLayout>
  );
}

export default SchedulePage;
