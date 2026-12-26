import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { EVENT_LABELS } from '../domain/constants.js';
import { formatLocalDateShort, getLocalDateString } from '../domain/dates.js';
import {
  computeApproachChallenge,
  computeDailyActivity,
  computeIndicators,
  normalizeApproachGoalPlan,
} from '../domain/indicators.js';
import { formatBRL, formatPercent, getContactDisplayName } from '../domain/formatters.js';
import { useCrm } from '../context/CrmContext.jsx';
import { GoalHeatmap } from '../components/indicators/GoalHeatmap.jsx';

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Hoje' },
  { key: '7d', label: 'Últimos 7 dias' },
  { key: '30d', label: 'Últimos 30 dias' },
  { key: 'month', label: 'Este mês' },
  { key: '90d', label: 'Últimos 90 dias' },
  { key: 'all', label: 'Todo o período' },
  { key: 'custom', label: 'Personalizado' },
];

export function IndicatorsView() {
  const {
    contacts,
    events,
    preferences,
    updatePreferences,
    filtersByView,
    updateViewFilter,
    openContact,
    indicatorsSubTab,
    setIndicatorsSubTab,
  } = useCrm();
  const filters = filtersByView.indicadores;
  const dailyApproachGoal = Number(preferences?.dailyApproachGoal) || 0;
  const todayYmd = getLocalDateString();
  const tableSectionRef = useRef(null);
  const activeTab = indicatorsSubTab;
  const setActiveTab = setIndicatorsSubTab;
  const [expandedDate, setExpandedDate] = useState(null);

  const approachPlan = useMemo(
    () => normalizeApproachGoalPlan(preferences?.approachGoalPlan),
    [preferences?.approachGoalPlan]
  );

  const challenge = useMemo(
    () =>
      computeApproachChallenge(contacts, events, approachPlan, {
        todayYmd,
        weeks: 53,
        fallbackGoal: dailyApproachGoal > 0 ? dailyApproachGoal : 10,
      }),
    [contacts, events, approachPlan, todayYmd, dailyApproachGoal]
  );

  const availableNiches = useMemo(() => {
    const set = new Set();
    contacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [contacts]);

  const availableChannels = useMemo(() => {
    const set = new Set();
    contacts.forEach((c) => {
      if (c.approachChannel) set.add(c.approachChannel);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [contacts]);

  const result = useMemo(
    () =>
      computeIndicators(contacts, events, {
        periodKey: filters.periodKey,
        customStart: filters.customStart,
        customEnd: filters.customEnd,
        niche: filters.niche,
        channel: filters.channel,
      }),
    [contacts, events, filters]
  );

  const activity = useMemo(
    () =>
      computeDailyActivity(contacts, events, {
        periodKey: filters.periodKey,
        customStart: filters.customStart,
        customEnd: filters.customEnd,
        niche: filters.niche,
        channel: filters.channel,
      }),
    [contacts, events, filters]
  );

  const hasGoalConfigured = challenge.active || dailyApproachGoal > 0;
  const getGoalForDate = (dateYmd) =>
    challenge.active ? (challenge.goalByDate[dateYmd] ?? 0) : dailyApproachGoal;

  const goalMetDaysCount = useMemo(
    () =>
      activity.days.filter((d) => {
        const goal = challenge.active
          ? (challenge.goalByDate[d.date] ?? 0)
          : dailyApproachGoal;
        return goal > 0 && d.approaches >= goal;
      }).length,
    [activity.days, challenge.active, challenge.goalByDate, dailyApproachGoal]
  );

  const handleStartChallenge = async () => {
    await updatePreferences(
      {
        approachGoalPlan: {
          startDate: todayYmd,
          baseGoal: dailyApproachGoal > 0 ? dailyApproachGoal : 10,
          step: 5,
          maxGoal: 50,
          demoteAfterFailures: 4,
          roundDays: 7,
          pauses: [],
        },
      },
      'Desafio de abordagens iniciado.'
    );
  };

  const handleSelectHeatmapDate = (dateYmd) => {
    const { start, end } = activity.range;
    const outOfRange = (start && dateYmd < start) || (end && dateYmd > end);
    if (outOfRange) {
      updateViewFilter('indicadores', {
        periodKey: 'custom',
        customStart: dateYmd,
        customEnd: dateYmd,
      });
    }
    setExpandedDate(dateYmd);
    window.setTimeout(() => {
      tableSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const { totals, rates } = result;
  const rows = filters.groupBy === 'channel' ? result.byChannel : result.byNiche;

  const funnelItems = [
    { label: 'Abordagens', value: totals.approached },
    { label: 'Respostas', value: totals.responded },
    { label: 'Interessados', value: totals.interested },
    { label: 'Prévias', value: totals.previews },
    { label: 'Propostas', value: totals.proposals },
    { label: 'Vendas', value: totals.sales },
  ];

  const rateItems = [
    {
      label: 'Resposta',
      hint: 'Leads que responderam / leads abordados',
      ...rates.response,
    },
    {
      label: 'Proposta',
      hint: 'Leads com proposta / leads abordados',
      ...rates.proposal,
    },
    {
      label: 'Fechamento de propostas',
      hint: 'Leads com proposta que fecharam / leads com proposta',
      ...rates.proposalClose,
    },
    {
      label: 'Conversão total',
      hint: 'Leads que fecharam / leads abordados',
      ...rates.totalConversion,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <header className="flex flex-col gap-4 border-b border-brand-stone pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Indicadores</h1>
          <p className="mt-1.5 max-w-[72ch] text-[14px] text-brand-muted">
            {activeTab === 'funil'
              ? 'Critério de coorte: considera os leads cuja primeira abordagem ocorreu no período escolhido, contando cada lead uma única vez por marco, incluindo resultados posteriores.'
              : 'Registro operacional dia a dia: contabiliza todas as abordagens, follow-ups concluídos, respostas, prévias, propostas e vendas executados em cada data.'}
          </p>
        </div>

        <div className="inline-flex rounded-[6px] border border-brand-stone bg-brand-white p-0.5 self-start sm:self-end shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('funil')}
            className={`rounded-[4px] px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
              activeTab === 'funil'
                ? 'bg-brand-black text-brand-ivory'
                : 'text-brand-graphite hover:text-brand-black'
            }`}
          >
            Funil de conversão
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('atividade')}
            className={`rounded-[4px] px-3 py-1.5 text-[12px] font-semibold cursor-pointer ${
              activeTab === 'atividade'
                ? 'bg-brand-black text-brand-ivory'
                : 'text-brand-graphite hover:text-brand-black'
            }`}
          >
            Atividade diária
          </button>
        </div>
      </header>

      {/* Filtros */}
      <section
        aria-label="Filtros de indicadores"
        className="flex flex-wrap items-end gap-3"
      >
        <div>
          <label
            htmlFor="ind-period"
            className="block text-[12px] font-medium text-brand-graphite"
          >
            Período
          </label>
          <select
            id="ind-period"
            value={filters.periodKey}
            onChange={(e) => updateViewFilter('indicadores', { periodKey: e.target.value })}
            className="mt-1 h-10 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] font-medium text-brand-black focus:border-brand-black focus:outline-none"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {filters.periodKey === 'custom' ? (
          <>
            <div>
              <label
                htmlFor="ind-start"
                className="block text-[12px] font-medium text-brand-graphite"
              >
                De
              </label>
              <input
                id="ind-start"
                type="date"
                value={filters.customStart}
                onChange={(e) =>
                  updateViewFilter('indicadores', { customStart: e.target.value })
                }
                className="mt-1 h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="ind-end"
                className="block text-[12px] font-medium text-brand-graphite"
              >
                Até
              </label>
              <input
                id="ind-end"
                type="date"
                value={filters.customEnd}
                onChange={(e) =>
                  updateViewFilter('indicadores', { customEnd: e.target.value })
                }
                className="mt-1 h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
              />
            </div>
          </>
        ) : null}

        <div>
          <label
            htmlFor="ind-niche"
            className="block text-[12px] font-medium text-brand-graphite"
          >
            Nicho
          </label>
          <select
            id="ind-niche"
            value={filters.niche}
            onChange={(e) => updateViewFilter('indicadores', { niche: e.target.value })}
            className="mt-1 h-10 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
          >
            <option value="">Todos os nichos</option>
            {availableNiches.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="ind-channel"
            className="block text-[12px] font-medium text-brand-graphite"
          >
            Canal
          </label>
          <select
            id="ind-channel"
            value={filters.channel}
            onChange={(e) => updateViewFilter('indicadores', { channel: e.target.value })}
            className="mt-1 h-10 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
          >
            <option value="">Todos os canais</option>
            {availableChannels.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>
      </section>

      {activeTab === 'funil' ? (
        <>
          {/* Funil editorial de volume */}
          <section aria-label="Volume do funil comercial">
        <div className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white">
          <div className="grid grid-cols-2 divide-x divide-y divide-brand-stone sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
            {funnelItems.map((item) => (
              <div key={item.label} className="px-4 py-4">
                <span className="block text-[12px] font-medium text-brand-muted">
                  {item.label}
                </span>
                <span className="mt-1.5 block font-heading text-[28px] font-extrabold leading-none tracking-[-0.03em] text-brand-black tabular-nums">
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          {/* Linha financeira separando claramente valor contratado de dinheiro recebido */}
          <div className="grid grid-cols-1 divide-y divide-brand-stone border-t border-brand-stone bg-brand-ivory/50 sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-4">
              <span className="editorial-label text-[11px] text-brand-muted">
                Valor contratado na coorte
              </span>
              <p className="mt-1 font-heading text-[26px] font-extrabold tracking-[-0.03em] text-brand-black tabular-nums">
                {totals.sales > 0 ? formatBRL(totals.contractedValue) : formatBRL(0)}
              </p>
              <p className="mt-0.5 text-[12px] text-brand-muted">
                Soma dos contratos fechados, independente do recebimento em caixa.
              </p>
            </div>
            <div className="px-5 py-4">
              <span className="editorial-label text-[11px] text-brand-muted">
                Dinheiro recebido registrado
              </span>
              <p className="mt-1 font-heading text-[26px] font-extrabold tracking-[-0.03em] text-brand-graphite tabular-nums">
                {totals.sales > 0 ? formatBRL(totals.receivedValue) : formatBRL(0)}
              </p>
              <p className="mt-0.5 text-[12px] text-brand-muted">
                Parcelas ou valores já recebidos informados nas fichas de clientes desta coorte.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Taxas de conversão com numerador e denominador visíveis */}
      <section aria-label="Taxas de conversão">
        <h2 className="mb-2.5 font-heading text-[16px] font-bold text-brand-black">
          Taxas da coorte
        </h2>
        <div className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white">
          <div className="grid grid-cols-1 divide-y divide-brand-stone sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {rateItems.map((rate) => {
              const formatted = formatPercent(rate.numerator, rate.denominator);
              return (
                <div key={rate.label} className="px-4 py-4">
                  <span className="block text-[13px] font-semibold text-brand-black">
                    {rate.label}
                  </span>
                  <div className="mt-2 flex items-baseline gap-2.5 tabular-nums">
                    <span className="font-heading text-[26px] font-extrabold leading-none tracking-[-0.03em] text-brand-black">
                      {formatted}
                    </span>
                    <span className="text-[13px] font-medium text-brand-muted">
                      {rate.numerator} / {rate.denominator}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[12px] text-brand-muted">{rate.hint}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Tabela comparativa compacta por Nicho ou Canal */}
      <section aria-label="Comparação por nicho ou canal" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-heading text-[16px] font-bold text-brand-black">
            Comparação por segmento
          </h2>
          <div
            role="group"
            aria-label="Agrupar comparação por"
            className="inline-flex rounded-[6px] border border-brand-stone bg-brand-white p-0.5"
          >
            {[
              { id: 'niche', label: 'Por nicho' },
              { id: 'channel', label: 'Por canal' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => updateViewFilter('indicadores', { groupBy: tab.id })}
                aria-pressed={filters.groupBy === tab.id}
                className={`h-8 rounded-[4px] px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                  filters.groupBy === tab.id
                    ? 'bg-brand-black text-brand-ivory'
                    : 'text-brand-graphite hover:text-brand-black'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-[8px] border border-brand-stone bg-brand-white px-5 py-7">
            <p className="text-[14px] font-medium text-brand-black">
              Nenhuma primeira abordagem registrada no recorte selecionado.
            </p>
            <p className="mt-1 text-[13px] text-brand-muted">
              Os indicadores são preenchidos naturalmente conforme você registra abordagens,
              respostas, prévias, propostas e fechamentos nas fichas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-[8px] border border-brand-stone bg-brand-white">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <thead>
                <tr className="border-b border-brand-stone bg-brand-ivory/65 text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-muted">
                  <th className="py-3 pl-5 pr-3">
                    {filters.groupBy === 'channel' ? 'Canal' : 'Nicho'}
                  </th>
                  <th className="py-3 px-3 text-right">Abord.</th>
                  <th className="py-3 px-3 text-right">Resp.</th>
                  <th className="py-3 px-3 text-right">Propostas</th>
                  <th className="py-3 px-3 text-right">Vendas</th>
                  <th className="py-3 px-3 text-right">Conversão</th>
                  <th className="py-3 pl-3 pr-5 text-right">Contratado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-stone text-[13px] tabular-nums">
                {rows.map((row) => (
                  <tr key={row.label} className="hover:bg-[#FAF7F2]">
                    <td className="py-3 pl-5 pr-3 font-medium text-brand-black">{row.label}</td>
                    <td className="py-3 px-3 text-right text-brand-graphite">{row.approached}</td>
                    <td className="py-3 px-3 text-right text-brand-graphite">{row.responded}</td>
                    <td className="py-3 px-3 text-right text-brand-graphite">{row.proposals}</td>
                    <td className="py-3 px-3 text-right font-semibold text-brand-black">
                      {row.sales}
                    </td>
                    <td className="py-3 px-3 text-right text-brand-graphite">
                      {formatPercent(row.sales, row.approached)}{' '}
                      <span className="text-[11px] text-brand-muted">
                        ({row.sales}/{row.approached})
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right font-medium text-brand-black">
                      {formatBRL(row.contractedValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Notas de transparência sobre dados legados ou vendas sem abordagem registrada */}
      {result.unprovenLegacyEventsCount > 0 || result.directSalesWithoutApproachInPeriod > 0 ? (
        <aside className="rounded-[6px] border border-brand-stone bg-brand-white/70 px-4 py-3 text-[12px] text-brand-muted space-y-1">
          {result.unprovenLegacyEventsCount > 0 ? (
            <p>
              Histórico legado sem data comprovada ({result.unprovenLegacyEventsCount}{' '}
              {result.unprovenLegacyEventsCount === 1 ? 'registro' : 'registros'}) fica fora dos
              cálculos por período.
            </p>
          ) : null}
          {result.directSalesWithoutApproachInPeriod > 0 ? (
            <p>
              Há {result.directSalesWithoutApproachInPeriod}{' '}
              {result.directSalesWithoutApproachInPeriod === 1
                ? 'venda registrada no período sem evento de primeira abordagem'
                : 'vendas registradas no período sem evento de primeira abordagem'}
              , por isso fora desta coorte de abordagem.
            </p>
          ) : null}
        </aside>
      ) : null}
        </>
      ) : (
        <div className="space-y-6">
          {/* Resumo operacional do período */}
          <section aria-label="Totais de atividade no período">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
              {[
                { label: 'Abordagens', value: activity.totals.approaches },
                { label: 'Follow-ups', value: activity.totals.followups },
                { label: 'Respostas', value: activity.totals.responses },
                { label: 'Prévias', value: activity.totals.previews },
                { label: 'Propostas', value: activity.totals.proposals },
                { label: 'Vendas', value: activity.totals.sales },
                {
                  label: 'Média / dia ativo',
                  value: activity.avgActionsPerActiveDay.toLocaleString('pt-BR', {
                    maximumFractionDigits: 1,
                  }),
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-[8px] border border-brand-stone bg-brand-white p-4"
                >
                  <div className="editorial-label text-[11px] text-brand-muted">{card.label}</div>
                  <div className="mt-1.5 font-heading text-[26px] font-extrabold tabular-nums text-brand-black">
                    {card.value}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <GoalHeatmap
            challenge={challenge}
            onSelectDate={handleSelectHeatmapDate}
            onStartChallenge={handleStartChallenge}
          />

          {/* Tabela dia a dia */}
          <section
            ref={tableSectionRef}
            aria-label="Atividade dia a dia"
            className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-stone px-4 py-3">
              <div>
                <h2 className="font-heading text-[15px] font-bold text-brand-black text-balance">
                  Atividade dia a dia ({activity.activeDays}{' '}
                  {activity.activeDays === 1 ? 'dia ativo' : 'dias ativos'}
                  {hasGoalConfigured
                    ? ` · meta batida em ${goalMetDaysCount} ${
                        goalMetDaysCount === 1 ? 'dia' : 'dias'
                      }`
                    : ''}
                  )
                </h2>
                <p className="text-[12px] text-brand-muted text-pretty">
                  Clique em qualquer dia para ver os contatos e ações executadas naquela data.
                </p>
              </div>
              <span
                className="text-[12px] font-semibold tabular-nums text-brand-black"
                title="Soma diária de contatos trabalhados em ações válidas para venda (exclui reagendamentos e encerramentos)."
              >
                Total: {activity.totals.totalActions}{' '}
                {activity.totals.totalActions === 1 ? 'interação' : 'interações'}
              </span>
            </div>

            {activity.days.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-brand-muted">
                Nenhuma atividade comercial registrada neste período com os filtros atuais.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.05em] text-brand-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Data</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Abordagens</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Follow-ups</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Respostas</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Prévias</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Propostas</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Vendas</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Encerrados</th>
                      <th
                        className="px-4 py-2.5 font-semibold text-right"
                        title="Soma diária de contatos trabalhados em ações válidas para venda (exclui reagendamentos e encerramentos)."
                      >
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/60 tabular-nums">
                    {activity.days.map((day) => {
                      const isExpanded = expandedDate === day.date;
                      return (
                        <tr
                          key={day.date}
                          onClick={() => setExpandedDate(isExpanded ? null : day.date)}
                          className={`cursor-pointer transition-colors ${
                            isExpanded ? 'bg-brand-ivory/80' : 'hover:bg-brand-ivory/40'
                          }`}
                        >
                          <td className="px-4 py-2.5 font-semibold text-brand-black whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5">
                              {isExpanded ? (
                                <ChevronDown className="h-3.5 w-3.5 text-brand-muted" />
                              ) : (
                                <ChevronRight className="h-3.5 w-3.5 text-brand-muted" />
                              )}
                              {formatLocalDateShort(day.date, false)}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {day.approaches > 0 ? (
                              (() => {
                                const dayGoal = getGoalForDate(day.date);
                                return dayGoal > 0 && day.approaches >= dayGoal ? (
                                  <span className="inline-flex items-center rounded-[4px] border border-[#C5E3D1] bg-[#E8F4ED] px-1.5 py-0.5 font-semibold text-[#1D6A40]">
                                    {day.approaches}
                                  </span>
                                ) : (
                                  day.approaches
                                );
                              })()
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">{day.followups || '-'}</td>
                          <td className="px-3 py-2.5 text-right">{day.responses || '-'}</td>
                          <td className="px-3 py-2.5 text-right">{day.previews || '-'}</td>
                          <td className="px-3 py-2.5 text-right">{day.proposals || '-'}</td>
                          <td className="px-3 py-2.5 text-right font-medium text-[#1D6A40]">
                            {day.sales || '-'}
                          </td>
                          <td className="px-3 py-2.5 text-right text-brand-muted">
                            {day.closures || '-'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-brand-black">
                            {day.totalActions}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {expandedDate ? (() => {
              const selectedDay = activity.days.find((d) => d.date === expandedDate);
              if (!selectedDay) return null;
              return (
                <div className="border-t border-brand-stone bg-brand-ivory/50 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2 pb-2">
                    <span className="editorial-label text-[11px] text-brand-muted">
                      Detalhe de {formatLocalDateShort(selectedDay.date, false)} (
                      {selectedDay.totalActions}{' '}
                      {selectedDay.totalActions === 1 ? 'contato' : 'contatos'} ·{' '}
                      {selectedDay.items.length}{' '}
                      {selectedDay.items.length === 1 ? 'registro' : 'registros'})
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpandedDate(null)}
                      className="text-[12px] font-medium text-brand-muted hover:text-brand-black cursor-pointer"
                    >
                      Fechar
                    </button>
                  </div>
                  <ul className="divide-y divide-brand-stone/60">
                    {selectedDay.items.map(({ event, contact }) => (
                      <li
                        key={event.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-[13px]"
                      >
                        <div className="min-w-0">
                          {contact ? (
                            <button
                              type="button"
                              onClick={(e) => openContact(contact.id, e.currentTarget)}
                              className="font-semibold text-brand-black hover:underline cursor-pointer text-left"
                            >
                              {getContactDisplayName(contact)}
                            </button>
                          ) : (
                            <span className="font-semibold text-brand-black">Contato</span>
                          )}
                          <span className="ml-2 text-brand-muted">
                            {EVENT_LABELS[event.type] || event.summary}
                          </span>
                          {event.details ? (
                            <span className="ml-2 text-[12px] text-brand-graphite">
                              ({event.details})
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[11px] tabular-nums text-brand-muted shrink-0">
                          {new Intl.DateTimeFormat('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          }).format(new Date(event.occurredAt))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })() : null}
          </section>
        </div>
      )}
    </div>
  );
}
