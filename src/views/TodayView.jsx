import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  MessageSquareText,
  Plus,
  Target,
  X,
} from 'lucide-react';
import { EVENT_LABELS, WALLETS } from '../domain/constants.js';
import {
  FOLLOWUP_STRATEGY_OPTIONS,
  classifyFollowupStrategy,
  filterTodayQueueByStrategy,
  getTodayQueues,
} from '../domain/contacts.js';
import {
  describeDueDate,
  formatLocalDateLong,
  formatLocalDateShort,
  getLocalDateString,
  isValidLocalDate,
} from '../domain/dates.js';
import { getOverdueReceivablesSummary } from '../domain/finance.js';
import {
  computeApproachChallenge,
  computeApproachGoalProgress,
  computeTodayActivitySummary,
  normalizeApproachGoalPlan,
} from '../domain/indicators.js';
import { formatBRL, getContactDisplayName, getContactSecondaryName } from '../domain/formatters.js';
import { useCrm } from '../context/CrmContext.jsx';
import {
  CloseContactModal,
  CompleteActionModal,
  RescheduleModal,
} from '../components/modals/ActionModals.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ModalDialog } from '../components/ui/Dialog.jsx';
import { UseTemplateModal } from '../components/modals/UseTemplateModal.jsx';
import { TodayGoalVisual } from '../components/indicators/TodayGoalVisual.jsx';

function QueueRow({
  contact,
  isSelected,
  isDrawerOpen,
  todayYmd,
  onOpen,
  onOpenTemplates,
  onComplete,
  onReschedule,
}) {
  const displayName = getContactDisplayName(contact);
  const secondaryName = getContactSecondaryName(contact);
  const dueInfo = describeDueDate(contact.nextActionDue, todayYmd);
  const isOverdue = dueInfo.status === 'overdue';

  return (
    <li
      className={`group relative border-b border-brand-stone last:border-b-0 transition-colors ${
        isSelected ? 'bg-[#EFE9DF]' : 'bg-brand-white hover:bg-[#FAF7F2]'
      }`}
    >
      {isSelected ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-[3px] bg-brand-accent"
        />
      ) : null}

      <div
        className={`flex flex-col gap-3 px-4 py-3.5 sm:px-5 ${
          isDrawerOpen ? '' : 'md:flex-row md:items-center md:justify-between md:gap-4'
        }`}
      >
        {/* Identificação + Próxima ação (clicável / acessível por teclado) */}
        <button
          type="button"
          onClick={(e) => onOpen(contact.id, e.currentTarget)}
          className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-brand-accent rounded-[4px]"
        >
          {/* Linha 1: negócio + etapa + prazo legível */}
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="font-heading text-[15px] font-bold text-brand-black break-words">
              {displayName}
            </span>
            {secondaryName ? (
              <span className="hidden sm:inline text-[13px] text-brand-muted truncate max-w-[180px]">
                {secondaryName}
              </span>
            ) : null}
            <span className="text-[12px] font-medium text-brand-muted">
              {contact.group === WALLETS.CLIENTS ? `Cliente · ${contact.stage}` : contact.stage}
            </span>
          </div>

          {/* Linha 2: próxima ação com largura livre + prazo explícito */}
          <p className="mt-1 text-[14px] leading-snug text-brand-graphite break-words line-clamp-2">
            {contact.nextAction || 'Retorno sem descrição definida'}
          </p>
          <span
            className={`mt-1 inline-block text-[12px] font-medium tabular-nums ${
              isOverdue ? 'text-status-error' : 'text-brand-accent'
            }`}
          >
            {dueInfo.label}
          </span>
        </button>

        {/* Ações diretas: Mensagem, Concluir e Reagendar */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 pt-0.5 md:pt-0">
          {onOpenTemplates ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOpenTemplates(contact)}
              aria-label={`Abrir template de mensagem para ${displayName}`}
            >
              <MessageSquareText className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Mensagem</span>
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onComplete(contact)}
            aria-label={`Concluir ação de ${displayName}`}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
            <span>Concluir</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onReschedule(contact)}
            aria-label={`Reagendar ação de ${displayName}`}
          >
            <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Reagendar</span>
          </Button>
        </div>
      </div>
    </li>
  );
}

export function TodayView() {
  const {
    contacts,
    events,
    finance,
    preferences,
    updatePreferences,
    filtersByView,
    updateViewFilter,
    selectedContactId,
    openContact,
    setQuickLeadOpen,
    setActiveView,
    openFinanceTab,
    openIndicatorsTab,
  } = useCrm();

  const [showUnplanned, setShowUnplanned] = useState(false);
  const [showTodayDone, setShowTodayDone] = useState(false);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [dailyGoalDraft, setDailyGoalDraft] = useState('');
  const [weeklyGoalDraft, setWeeklyGoalDraft] = useState('');
  const [startDateDraft, setStartDateDraft] = useState('');
  const [pausesDraft, setPausesDraft] = useState([]);
  const [pauseStartDraft, setPauseStartDraft] = useState('');
  const [pauseEndDraft, setPauseEndDraft] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [completingContact, setCompletingContact] = useState(null);
  const [reschedulingContact, setReschedulingContact] = useState(null);
  const [closingContact, setClosingContact] = useState(null);
  const [templateContact, setTemplateContact] = useState(null);
  const [closingInitialNote, setClosingInitialNote] = useState('');
  const [closingInitialResponded, setClosingInitialResponded] = useState(false);

  const todayYmd = getLocalDateString();
  const todayLong = formatLocalDateLong(new Date());

  const { overdue, dueToday, unplanned } = useMemo(
    () => getTodayQueues(contacts, todayYmd),
    [contacts, todayYmd]
  );

  const activeStrategy = filtersByView?.hoje?.strategy || 'all';

  const strategyCounts = useMemo(() => {
    const counts = {
      all: 0,
      followup_1: 0,
      followup_2: 0,
      break_up: 0,
      other: 0,
    };
    for (const contact of [...overdue, ...dueToday]) {
      counts.all += 1;
      const key = classifyFollowupStrategy(contact);
      counts[key] = (counts[key] || 0) + 1;
    }
    return counts;
  }, [overdue, dueToday]);

  const filteredOverdue = useMemo(
    () => filterTodayQueueByStrategy(overdue, activeStrategy),
    [overdue, activeStrategy]
  );

  const filteredDueToday = useMemo(
    () => filterTodayQueueByStrategy(dueToday, activeStrategy),
    [dueToday, activeStrategy]
  );

  const visibleStrategyOptions = useMemo(
    () =>
      FOLLOWUP_STRATEGY_OPTIONS.filter(
        (opt) => opt.id !== 'other' || strategyCounts.other > 0 || activeStrategy === 'other'
      ),
    [strategyCounts.other, activeStrategy]
  );

  const activeStrategyLabel =
    FOLLOWUP_STRATEGY_OPTIONS.find((opt) => opt.id === activeStrategy)?.label || 'Todos';

  const overdueReceivables = useMemo(
    () => getOverdueReceivablesSummary(finance.receivables, finance.sales, todayYmd),
    [finance.receivables, finance.sales, todayYmd]
  );

  const todayActivity = useMemo(
    () => computeTodayActivitySummary(contacts, events, todayYmd),
    [contacts, events, todayYmd]
  );

  const dailyApproachGoal = Number(preferences?.dailyApproachGoal) || 0;
  const weeklyApproachGoal = Number(preferences?.weeklyApproachGoal) || 0;

  const approachPlan = useMemo(
    () => normalizeApproachGoalPlan(preferences?.approachGoalPlan),
    [preferences?.approachGoalPlan]
  );

  const challenge = useMemo(
    () =>
      computeApproachChallenge(contacts, events, approachPlan, {
        todayYmd,
        fallbackGoal: dailyApproachGoal > 0 ? dailyApproachGoal : 10,
      }),
    [contacts, events, approachPlan, todayYmd, dailyApproachGoal]
  );

  const effectiveDailyGoal = challenge.active
    ? challenge.todayPaused
      ? 0
      : challenge.todayGoal
    : dailyApproachGoal;

  const approachGoalProgress = useMemo(
    () =>
      computeApproachGoalProgress(contacts, events, {
        dailyGoal: effectiveDailyGoal,
        weeklyGoal: weeklyApproachGoal,
        todayYmd,
      }),
    [contacts, events, effectiveDailyGoal, weeklyApproachGoal, todayYmd]
  );

  const handleOpenGoalModal = () => {
    if (approachPlan) {
      setDailyGoalDraft(String(approachPlan.baseGoal));
      setStartDateDraft(approachPlan.startDate);
      setPausesDraft(Array.isArray(approachPlan.pauses) ? approachPlan.pauses : []);
    } else {
      setDailyGoalDraft(dailyApproachGoal > 0 ? String(dailyApproachGoal) : '');
      setStartDateDraft('');
      setPausesDraft([]);
    }
    setPauseStartDraft('');
    setPauseEndDraft('');
    setWeeklyGoalDraft(weeklyApproachGoal > 0 ? String(weeklyApproachGoal) : '');
    setGoalModalOpen(true);
  };

  const handleAddPause = () => {
    if (!isValidLocalDate(pauseStartDraft) || !isValidLocalDate(pauseEndDraft)) return;
    const [start, end] =
      pauseStartDraft <= pauseEndDraft
        ? [pauseStartDraft, pauseEndDraft]
        : [pauseEndDraft, pauseStartDraft];
    setPausesDraft((prev) =>
      [...prev, { start, end }].sort((a, b) =>
        a.start === b.start ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)
      )
    );
    setPauseStartDraft('');
    setPauseEndDraft('');
  };

  const handleRemovePause = (index) => {
    setPausesDraft((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSaveApproachGoals = async (e) => {
    e.preventDefault();
    setSavingGoal(true);
    try {
      const nextWeekly = Math.max(0, Math.round(Number(weeklyGoalDraft) || 0));
      if (approachPlan) {
        const parsedBase = Math.round(Number(dailyGoalDraft) || approachPlan.baseGoal);
        const nextBase = Math.min(Math.max(1, parsedBase), approachPlan.maxGoal);
        const nextStartDate = isValidLocalDate(startDateDraft)
          ? startDateDraft
          : approachPlan.startDate;
        let nextPauses = [...pausesDraft];
        if (isValidLocalDate(pauseStartDraft) && isValidLocalDate(pauseEndDraft)) {
          const [start, end] =
            pauseStartDraft <= pauseEndDraft
              ? [pauseStartDraft, pauseEndDraft]
              : [pauseEndDraft, pauseStartDraft];
          nextPauses.push({ start, end });
        }
        nextPauses.sort((a, b) =>
          a.start === b.start ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)
        );
        await updatePreferences(
          {
            approachGoalPlan: {
              ...approachPlan,
              baseGoal: nextBase,
              startDate: nextStartDate,
              pauses: nextPauses,
            },
            weeklyApproachGoal: nextWeekly,
          },
          'Meta de abordagens atualizada.'
        );
      } else {
        const nextDaily = Math.max(0, Math.round(Number(dailyGoalDraft) || 0));
        await updatePreferences(
          { dailyApproachGoal: nextDaily, weeklyApproachGoal: nextWeekly },
          'Meta de abordagens atualizada.'
        );
      }
      setGoalModalOpen(false);
    } finally {
      setSavingGoal(false);
    }
  };

  const isBrandNew = contacts.length === 0;
  const isQueueEmpty = overdue.length === 0 && dueToday.length === 0;

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-stone pb-5">
        <div className="min-w-0">
          <h1 className="page-title">Hoje</h1>
          <p className="mt-1 text-[14px] text-brand-muted">{todayLong}</p>
        </div>
        <div className="hidden lg:block">
          <Button variant="primary" onClick={() => setQuickLeadOpen(true)}>
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Novo lead</span>
          </Button>
        </div>
      </header>

      {/* Aviso discreto de cobranças vencidas */}
      {overdueReceivables.count > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#E6B8B4] bg-[#FCECEB] px-4 py-2.5 text-[13px] text-status-error"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>
              <strong>
                {overdueReceivables.count}{' '}
                {overdueReceivables.count === 1 ? 'parcela vencida' : 'parcelas vencidas'}
              </strong>{' '}
              no Financeiro ({formatBRL(overdueReceivables.totalAmount)}).
            </span>
          </div>
          <button
            type="button"
            onClick={() => openFinanceTab('recebimentos')}
            className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline cursor-pointer shrink-0"
          >
            <span>Ver cobranças</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* Faixa compacta: Realizado hoje + Meta de abordagens */}
      {!isBrandNew ? (
        <section
          aria-label="Realizado hoje"
          className="rounded-[8px] border border-brand-stone bg-brand-white px-4 py-3 space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[13px]">
              <span className="editorial-label text-[11px] text-brand-muted">Realizado hoje</span>
              <span className="tabular-nums text-brand-graphite">
                Abordagens:{' '}
                <strong className="font-semibold text-brand-black">
                  {todayActivity.approaches}
                  {approachGoalProgress.dailyGoal > 0 ? ` / ${approachGoalProgress.dailyGoal}` : ''}
                </strong>
              </span>
              <span className="tabular-nums text-brand-graphite">
                Follow-ups:{' '}
                <strong className="font-semibold text-brand-black">
                  {todayActivity.followups}
                </strong>
              </span>
              {todayActivity.responses > 0 ? (
                <span className="tabular-nums text-brand-graphite">
                  Respostas:{' '}
                  <strong className="font-semibold text-brand-black">
                    {todayActivity.responses}
                  </strong>
                </span>
              ) : null}
              <span className="tabular-nums text-brand-graphite">
                Prévias:{' '}
                <strong className="font-semibold text-brand-black">
                  {todayActivity.previews}
                </strong>
              </span>
              <span className="tabular-nums text-brand-graphite">
                Propostas:{' '}
                <strong className="font-semibold text-brand-black">
                  {todayActivity.proposals}
                </strong>
              </span>
              {todayActivity.sales > 0 ? (
                <span className="tabular-nums text-[#1D6A40]">
                  Vendas:{' '}
                  <strong className="font-semibold">{todayActivity.sales}</strong>
                </span>
              ) : null}
              {todayActivity.closures > 0 ? (
                <span
                  className="tabular-nums text-brand-muted"
                  title="Descartes e encerramentos do dia (não somam no Total de ações comerciais)."
                >
                  Encerrados:{' '}
                  <strong className="font-semibold text-brand-graphite">
                    {todayActivity.closures}
                  </strong>
                </span>
              ) : null}
              <span
                className="tabular-nums text-brand-graphite"
                title="Contatos trabalhados em ações válidas para venda hoje (exclui reagendamentos e encerramentos; sem somar dobrado quando o mesmo lead tem mais de um registro no dia)."
              >
                Total:{' '}
                <strong className="font-semibold text-brand-black">
                  {todayActivity.totalActions}
                </strong>
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleOpenGoalModal}
                className="inline-flex items-center gap-1 rounded-[5px] border border-brand-stone px-2 py-1 text-[12px] font-medium text-brand-graphite hover:bg-brand-ivory hover:text-brand-black cursor-pointer"
              >
                <Target className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{effectiveDailyGoal > 0 || weeklyApproachGoal > 0 ? 'Editar meta' : 'Definir meta'}</span>
              </button>

              {todayActivity.items.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowTodayDone((v) => !v)}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-accent hover:underline cursor-pointer"
                >
                  <span>{showTodayDone ? 'Ocultar resumo' : 'Ver resumo'}</span>
                  {showTodayDone ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                </button>
              ) : null}
            </div>
          </div>

          <TodayGoalVisual
            approachGoalProgress={approachGoalProgress}
            challenge={challenge}
            onGoToTriage={() => setActiveView('triagem')}
            onOpenFullHeatmap={() => openIndicatorsTab('atividade')}
          />

          {showTodayDone && todayActivity.items.length > 0 ? (
            <div className="mt-3 border-t border-brand-stone pt-2">
              {todayActivity.items.length > todayActivity.totalActions ? (
                <p className="pb-2 text-[12px] text-brand-muted text-pretty">
                  {todayActivity.totalActions}{' '}
                  {todayActivity.totalActions === 1
                    ? 'contato movimentado'
                    : 'contatos movimentados'}{' '}
                  hoje ({todayActivity.items.length} registros no histórico).
                </p>
              ) : null}
              <ul className="divide-y divide-brand-stone/60">
                {todayActivity.items.map(({ event, contact }) => (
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
          ) : null}
        </section>
      ) : null}

      {/* Instalação nova: base vazia */}
      {isBrandNew ? (
        <section className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-10 text-left sm:px-8">
          <span className="editorial-label text-brand-accent">Início da operação</span>
          <h2 className="mt-2 font-heading text-[22px] font-bold text-brand-black">
            Sua fila de trabalho começa pelo primeiro contato.
          </h2>
          <p className="mt-2 max-w-[56ch] text-[15px] text-brand-graphite">
            Cadastre um negócio em prospecção com o próximo passo combinado. A partir disso, a tela
            Hoje organiza automaticamente o que está atrasado e o que vence no dia.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="primary" size="lg" onClick={() => setQuickLeadOpen(true)}>
              <Plus className="h-4 w-4" strokeWidth={2} />
              <span>Cadastrar primeiro lead</span>
            </Button>
            <Button variant="secondary" size="lg" onClick={() => setActiveView('backup')}>
              Restaurar backup existente
            </Button>
          </div>
        </section>
      ) : (
        <>
          {/* Fila principal: Atrasados + Para hoje */}
          {isQueueEmpty ? (
            <section className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-8">
              <h2 className="font-heading text-[18px] font-bold text-brand-black">
                Nenhum retorno pendente para hoje.
              </h2>
              <p className="mt-1.5 max-w-[54ch] text-[14px] text-brand-muted">
                Sua agenda do dia está em dia. Você pode revisar a prospecção ativa ou planejar
                retornos para contatos sem data definida.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <Button variant="secondary" onClick={() => setActiveView('prospeccao')}>
                  <span>Abrir Prospecção</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Button>
                {unplanned.length > 0 ? (
                  <Button variant="ghost" onClick={() => setShowUnplanned(true)}>
                    Ver sem próxima ação ({unplanned.length})
                  </Button>
                ) : null}
              </div>
            </section>
          ) : (
            <div className="space-y-6">
              {/* Filtro rápido por estratégia de follow-up */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-medium text-brand-muted">Estratégia:</span>
                <div
                  role="group"
                  aria-label="Filtrar fila por estratégia de follow-up"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {visibleStrategyOptions.map((opt) => {
                    const isActive = activeStrategy === opt.id;
                    const count = strategyCounts[opt.id] || 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => updateViewFilter('hoje', { strategy: opt.id })}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'border-brand-black bg-brand-black text-brand-ivory'
                            : 'border-brand-stone bg-brand-white text-brand-graphite hover:bg-brand-ivory hover:text-brand-black'
                        }`}
                      >
                        <span>{opt.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums ${
                            isActive
                              ? 'bg-brand-ivory/20 text-brand-ivory'
                              : 'bg-surface-subtle text-brand-muted'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {activeStrategy !== 'all' &&
              filteredOverdue.length === 0 &&
              filteredDueToday.length === 0 ? (
                <section className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-7">
                  <p className="text-[14px] text-brand-graphite text-pretty">
                    Nenhum retorno pendente em <strong className="text-brand-black">{activeStrategyLabel}</strong>.
                  </p>
                  <div className="mt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => updateViewFilter('hoje', { strategy: 'all' })}
                    >
                      Mostrar todos ({strategyCounts.all})
                    </Button>
                  </div>
                </section>
              ) : (
                <>
                  {/* Grupo Atrasados */}
                  <section aria-labelledby="heading-overdue">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <h2
                          id="heading-overdue"
                          className="font-heading text-[15px] font-bold text-brand-black text-balance"
                        >
                          Atrasados
                        </h2>
                        <span
                          className={`tabular-nums rounded-[4px] px-2 py-0.5 text-[12px] font-semibold ${
                            filteredOverdue.length > 0
                              ? 'bg-[#FCECEB] text-status-error'
                              : 'bg-surface-subtle text-brand-muted'
                          }`}
                        >
                          {filteredOverdue.length}
                        </span>
                        {activeStrategy !== 'all' && filteredOverdue.length !== overdue.length ? (
                          <span className="text-[12px] tabular-nums text-brand-muted">
                            de {overdue.length}
                          </span>
                        ) : null}
                      </div>
                      {filteredOverdue.length > 0 ? (
                        <span className="text-[12px] text-brand-muted">Mais antigos primeiro</span>
                      ) : null}
                    </div>

                    {filteredOverdue.length === 0 ? (
                      <div className="rounded-[6px] border border-brand-stone bg-brand-white/70 px-4 py-3 text-[13px] text-brand-muted text-pretty">
                        {activeStrategy === 'all'
                          ? 'Nenhum retorno atrasado.'
                          : 'Nenhum retorno atrasado neste filtro.'}
                      </div>
                    ) : (
                      <ul
                        role="list"
                        className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white"
                      >
                        {filteredOverdue.map((contact) => (
                          <QueueRow
                            key={contact.id}
                            contact={contact}
                            isSelected={selectedContactId === contact.id}
                            isDrawerOpen={Boolean(selectedContactId)}
                            todayYmd={todayYmd}
                            onOpen={openContact}
                            onOpenTemplates={setTemplateContact}
                            onComplete={setCompletingContact}
                            onReschedule={setReschedulingContact}
                          />
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Grupo Para hoje */}
                  <section aria-labelledby="heading-today">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <h2
                          id="heading-today"
                          className="font-heading text-[15px] font-bold text-brand-black text-balance"
                        >
                          Para hoje
                        </h2>
                        <span className="tabular-nums rounded-[4px] bg-surface-subtle px-2 py-0.5 text-[12px] font-semibold text-brand-graphite">
                          {filteredDueToday.length}
                        </span>
                        {activeStrategy !== 'all' && filteredDueToday.length !== dueToday.length ? (
                          <span className="text-[12px] tabular-nums text-brand-muted">
                            de {dueToday.length}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {filteredDueToday.length === 0 ? (
                      <div className="rounded-[6px] border border-brand-stone bg-brand-white/70 px-4 py-3 text-[13px] text-brand-muted text-pretty">
                        {activeStrategy === 'all'
                          ? 'Nenhum retorno agendado para hoje.'
                          : 'Nenhum retorno agendado para hoje neste filtro.'}
                      </div>
                    ) : (
                      <ul
                        role="list"
                        className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white"
                      >
                        {filteredDueToday.map((contact) => (
                          <QueueRow
                            key={contact.id}
                            contact={contact}
                            isSelected={selectedContactId === contact.id}
                            isDrawerOpen={Boolean(selectedContactId)}
                            todayYmd={todayYmd}
                            onOpen={openContact}
                            onOpenTemplates={setTemplateContact}
                            onComplete={setCompletingContact}
                            onReschedule={setReschedulingContact}
                          />
                        ))}
                      </ul>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

          {/* Acesso secundário: Sem próxima ação (incluindo ações sem data definida) */}
          <section
            aria-labelledby="heading-unplanned"
            className="border-t border-brand-stone pt-5"
          >
            <button
              type="button"
              id="heading-unplanned"
              aria-expanded={showUnplanned}
              onClick={() => setShowUnplanned((prev) => !prev)}
              className="flex w-full items-center justify-between gap-3 rounded-[6px] px-2 py-2 text-left hover:bg-surface-subtle/80 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {showUnplanned ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-brand-muted" strokeWidth={1.75} />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0 text-brand-muted" strokeWidth={1.75} />
                )}
                <span className="font-heading text-[15px] font-bold text-brand-black">
                  Sem próxima ação
                </span>
                <span className="tabular-nums rounded-[4px] bg-surface-subtle px-2 py-0.5 text-[12px] font-semibold text-brand-graphite">
                  {unplanned.length}
                </span>
              </div>
              <span className="hidden sm:inline text-[12px] text-brand-muted">
                Contatos ativos sem data de retorno para planejar
              </span>
            </button>

            {showUnplanned ? (
              unplanned.length === 0 ? (
                <p className="mt-2 px-2 text-[13px] text-brand-muted">
                  Todos os contatos ativos possuem próxima ação com data definida.
                </p>
              ) : (
                <ul
                  role="list"
                  className="mt-2.5 overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white"
                >
                  {unplanned.map((contact) => {
                    const displayName = getContactDisplayName(contact);
                    const isSelected = selectedContactId === contact.id;
                    return (
                      <li
                        key={contact.id}
                        className={`relative border-b border-brand-stone last:border-b-0 ${
                          isSelected ? 'bg-[#EFE9DF]' : 'bg-brand-white hover:bg-[#FAF7F2]'
                        }`}
                      >
                        {isSelected ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-[3px] bg-brand-accent"
                          />
                        ) : null}
                        <div className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                          <button
                            type="button"
                            onClick={(e) => openContact(contact.id, e.currentTarget)}
                            className="min-w-0 flex-1 text-left cursor-pointer rounded-[4px]"
                          >
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-heading text-[14px] font-bold text-brand-black break-words">
                                {displayName}
                              </span>
                              <span className="text-[12px] text-brand-muted">
                                {contact.group === WALLETS.CLIENTS
                                  ? `Cliente · ${contact.stage}`
                                  : contact.stage}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[13px] text-brand-graphite break-words">
                              {contact.hasActionWithoutDate
                                ? `Sem prazo definido: ${contact.nextAction}`
                                : 'Nenhuma próxima ação registrada'}
                            </p>
                          </button>

                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setReschedulingContact(contact)}
                          >
                            <Calendar className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Agendar</span>
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : null}
          </section>
        </>
      )}

      <CompleteActionModal
        contact={completingContact}
        open={Boolean(completingContact)}
        onOpenChange={(open) => {
          if (!open) setCompletingContact(null);
        }}
        onRequestCloseContact={(targetContact, noteText, responded) => {
          setCompletingContact(null);
          setClosingInitialNote(noteText || '');
          setClosingInitialResponded(Boolean(responded));
          setClosingContact(targetContact);
        }}
      />
      <RescheduleModal
        contact={reschedulingContact}
        open={Boolean(reschedulingContact)}
        onOpenChange={(open) => {
          if (!open) setReschedulingContact(null);
        }}
      />
      <CloseContactModal
        contact={closingContact}
        open={Boolean(closingContact)}
        initialNote={closingInitialNote}
        initialLeadResponded={closingInitialResponded}
        onOpenChange={(open) => {
          if (!open) {
            setClosingContact(null);
            setClosingInitialNote('');
            setClosingInitialResponded(false);
          }
        }}
      />

      <ModalDialog
        open={goalModalOpen}
        onOpenChange={setGoalModalOpen}
        title="Meta de abordagens"
        description="Defina seu ritmo diário e semanal (segunda a domingo) para acompanhar o progresso direto na tela Hoje."
        maxWidthClass="max-w-[440px]"
      >
        <form onSubmit={handleSaveApproachGoals} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="goal-daily-approaches"
                className="block text-[12px] font-medium text-brand-graphite mb-1"
              >
                {approachPlan ? 'Meta inicial do desafio' : 'Meta diária (abordagens)'}
              </label>
              <input
                id="goal-daily-approaches"
                type="number"
                min={approachPlan ? '1' : '0'}
                max={approachPlan ? String(approachPlan.maxGoal) : undefined}
                step="1"
                value={dailyGoalDraft}
                onChange={(e) => setDailyGoalDraft(e.target.value)}
                placeholder="Ex.: 10"
                className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="goal-weekly-approaches"
                className="block text-[12px] font-medium text-brand-graphite mb-1"
              >
                Meta semanal (seg a dom)
              </label>
              <input
                id="goal-weekly-approaches"
                type="number"
                min="0"
                step="1"
                value={weeklyGoalDraft}
                onChange={(e) => setWeeklyGoalDraft(e.target.value)}
                placeholder="Ex.: 50"
                className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
              />
            </div>
          </div>
          {approachPlan ? (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="goal-challenge-start-date"
                  className="block text-[12px] font-medium text-brand-graphite mb-1"
                >
                  Início do desafio
                </label>
                <input
                  id="goal-challenge-start-date"
                  type="date"
                  value={startDateDraft}
                  onChange={(e) => setStartDateDraft(e.target.value)}
                  className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
                />
              </div>
              <p className="text-[12px] text-brand-muted text-pretty">
                {challenge.todayPaused && challenge.activePause
                  ? `Em pausa até ${formatLocalDateShort(challenge.activePause.end, false)}. Meta na retomada: ${challenge.todayGoal}.`
                  : `Meta de hoje: ${challenge.todayGoal}. Sobe ${approachPlan.step} a cada ${approachPlan.roundDays} dias perfeitos, até ${approachPlan.maxGoal}.`}
              </p>

              <div className="space-y-2.5 border-t border-brand-stone/70 pt-3">
                <div>
                  <p className="text-[12px] font-medium text-brand-graphite">
                    Pausas (não contam na meta)
                  </p>
                  <p className="text-[11px] text-brand-muted text-pretty">
                    Dias de pausa não contam como falha, não quebram a sequência e congelam a rodada.
                  </p>
                </div>

                {pausesDraft.length > 0 ? (
                  <ul className="space-y-1.5">
                    {pausesDraft.map((pause, idx) => (
                      <li
                        key={`${pause.start}-${pause.end}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-[6px] border border-brand-stone bg-brand-ivory/50 px-2.5 py-1.5 text-[12px] text-brand-black tabular-nums"
                      >
                        <span>
                          {formatLocalDateShort(pause.start, true)} a{' '}
                          {formatLocalDateShort(pause.end, true)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemovePause(idx)}
                          aria-label={`Remover pausa de ${formatLocalDateShort(pause.start, true)} a ${formatLocalDateShort(pause.end, true)}`}
                          className="rounded p-1 text-brand-muted hover:bg-brand-stone/40 hover:text-brand-black cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={2} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="goal-pause-start"
                      className="block text-[11px] font-medium text-brand-graphite mb-1"
                    >
                      Início
                    </label>
                    <input
                      id="goal-pause-start"
                      type="date"
                      value={pauseStartDraft}
                      onChange={(e) => setPauseStartDraft(e.target.value)}
                      className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="goal-pause-end"
                      className="block text-[11px] font-medium text-brand-graphite mb-1"
                    >
                      Fim
                    </label>
                    <input
                      id="goal-pause-end"
                      type="date"
                      value={pauseEndDraft}
                      onChange={(e) => setPauseEndDraft(e.target.value)}
                      className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
                    />
                  </div>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleAddPause}
                  disabled={!isValidLocalDate(pauseStartDraft) || !isValidLocalDate(pauseEndDraft)}
                >
                  Adicionar pausa
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-[12px] text-brand-muted text-pretty">
              Deixe 0 ou vazio para ocultar a meta correspondente.
            </p>
          )}
          <div className="flex justify-end gap-2 border-t border-brand-stone pt-3">
            <Button type="button" variant="secondary" onClick={() => setGoalModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={savingGoal}>
              {savingGoal ? 'Salvando...' : 'Salvar meta'}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <UseTemplateModal
        open={Boolean(templateContact)}
        onOpenChange={(open) => {
          if (!open) setTemplateContact(null);
        }}
        contact={templateContact}
      />
    </div>
  );
}
