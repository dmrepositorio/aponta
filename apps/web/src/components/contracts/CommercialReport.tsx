import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { EzAlert, EzButton, EzComboBox, EzSpinner, EzTextInput } from '../ds';
import { contractMoney } from './contractLabels';
import { brasiliaWallClockIso } from '../../lib/billingTime';

import {
  CommercialResultTable,
  type CommercialResult,
} from './CommercialResultTable';
export { CommercialResultTable, type CommercialResult };
const money = (cents: number | null) =>
  contractMoney(cents == null ? null : cents / 100);
interface CostRate {
  id: string;
  userId: string;
  effectiveFrom: string;
  hourlyCostCents: number;
  user: { id: string; name: string };
}
export function CommercialReport({
  contracts,
}: {
  contracts: { id: string; name?: string | null }[];
}) {
  const filters = useRef<HTMLDivElement>(null);
  const [contractId, setContractId] = useState('');
  const [month, setMonth] = useState('');
  const [userId, setUserId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [hourly, setHourly] = useState('');
  const [error, setError] = useState('');
  const client = useQueryClient();
  const report = useQuery({
    queryKey: ['reports', 'commercial', contractId, month],
    queryFn: async () =>
      (
        await api.get<CommercialResult[]>('/reports/commercial', {
          params: {
            contractId: contractId || undefined,
            month: month || undefined,
          },
        })
      ).data,
  });
  const costs = useQuery({
    queryKey: ['cost-rates'],
    queryFn: async () =>
      (await api.get<CostRate[]>('/contracts/cost-rates')).data,
  });
  const agents = useQuery({
    queryKey: ['agents'],
    queryFn: async () =>
      (await api.get<{ id: string; name: string }[]>('/users/agents')).data,
  });
  const save = useMutation({
    mutationFn: async () =>
      api.post('/contracts/cost-rates', {
        userId,
        effectiveFrom: brasiliaWallClockIso(
          effectiveFrom.slice(0, 10),
          effectiveFrom.slice(11, 16),
        ),
        hourlyCostCents: Math.round(Number(hourly) * 100),
      }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['cost-rates'] });
      setHourly('');
      setError('');
    },
  });
  return (
    <div className="commercial-report space-y-5">
      <EzAlert variant="info">
        Indicadores internos e informativos. Receita contratada não é
        recebimento; resultado operacional não inclui impostos ou despesas
        gerais. Custos ausentes deixam o resultado desconhecido. Preço de
        empreito e mensalidade entram uma vez, sem repetição por apontamento.
      </EzAlert>
      <div ref={filters} className="commercial-filters grid items-start gap-3">
        <EzComboBox
          id="commercial-contract"
          label="Contrato gerencial"
          value={contractId}
          onChange={(event) => setContractId(event.target.value)}
        >
          <option value="">Todos</option>
          {contracts.map((contract) => (
            <option key={contract.id} value={contract.id}>
              {contract.name || contract.id}
            </option>
          ))}
        </EzComboBox>
        <EzTextInput
          id="commercial-month"
          label="Competência gerencial"
          type="month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          message="Em branco: mês atual para contratos mensais/avulsos; empreito no total do projeto."
        />
        <EzButton
          type="button"
          size="medium"
          variant="tertiary"
          className="self-start justify-self-start text-brand-700"
          label="Limpar filtros"
          disabled={!contractId && !month}
          onClick={() => {
            setContractId('');
            setMonth('');
            filters.current
              ?.querySelector<HTMLElement>('[role="combobox"]')
              ?.focus();
          }}
        />
      </div>
      {report.isLoading && <EzSpinner label="Carregando resultado..." />}
      {report.isError && (
        <EzAlert variant="error">
          Não foi possível carregar o resultado gerencial.
        </EzAlert>
      )}
      {!report.isError && report.data && (
        <CommercialResultTable
          month={month}
          filtered={!!contractId}
          rows={report.data}
        />
      )}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Custo por técnico e vigência</h2>
        <p className="text-sm">
          Alterações criam uma nova condição e preservam custos já registrados.
        </p>
        {costs.isError && (
          <EzAlert variant="error">Erro ao consultar custos.</EzAlert>
        )}
        <ul className="space-y-1 text-sm text-gray-700 [overflow-wrap:anywhere]">
          {costs.data?.map((rate) => (
            <li key={rate.id}>
              {rate.user.name} · {money(rate.hourlyCostCents)}/h · desde{' '}
              {new Date(rate.effectiveFrom).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
              })}
            </li>
          ))}
        </ul>
        {/* #908: noValidate deixa o aviso da tela valer; sem ele o Chrome barra 100,123 com a mensagem nativa. */}
        <form
          noValidate
          className="commercial-cost grid items-start gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              !userId ||
              !effectiveFrom ||
              hourly === '' ||
              !Number.isFinite(Number(hourly)) ||
              Number(hourly) < 0 ||
              !/^\d+(\.\d{1,2})?$/.test(hourly)
            ) {
              setError(
                'Informe técnico, vigência e custo válido com até duas casas decimais.',
              );
              return;
            }
            save.mutate(undefined, {
              onError: () =>
                setError(
                  'Não foi possível salvar o custo. Verifique a vigência.',
                ),
            });
          }}
        >
          <EzComboBox
            id="cost-user"
            label="Técnico"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            <option value="">Selecione</option>
            {agents.data?.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name}
              </option>
            ))}
          </EzComboBox>
          <EzTextInput
            id="cost-effective"
            label="Custo vigente desde"
            message="Data e hora no horário de Brasília."
            type="datetime-local"
            required
            value={effectiveFrom}
            onChange={(event) => setEffectiveFrom(event.target.value)}
          />
          <EzTextInput
            id="cost-hourly"
            label="Custo por hora (R$)"
            type="number"
            min="0"
            step="0.01"
            value={hourly}
            onChange={(event) => setHourly(event.target.value)}
          />
          <EzButton
            type="submit"
            label="Registrar custo"
            disabled={save.isPending}
          />
        </form>
        {error && <EzAlert variant="error">{error}</EzAlert>}
      </section>
    </div>
  );
}
