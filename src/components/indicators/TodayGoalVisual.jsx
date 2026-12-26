import { useMemo } from 'react';
import { Check, ChevronRight, Flame } from 'lucide-react';
import { addLocalDays, formatLocalDateShort, parseLocalDate } from '../../domain/dates.js';

const LEVEL_COLORS = ['#EDE8DF', '#D6EBDD', '#9CCBAE', '#237A4B', '#165434'];
const SHORT_WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function getSlotSizeClass(dailyGoal) {
  if (dailyGoal <= 15) return 'h-[20px] w-[20px] rounded-[4px]';
  if (dailyGoal <= 25) return 'h-[16px] w-[16px] rounded-[3px]';
  return 'h-[14px] w-[14px] rounded-[3px]';
}

function getRoundSummaryText(challenge) {
  const { plan, currentRound, nextGoalIfPerfect, demoteGoal, todayPaused, activePause } = challenge;
  if (todayPaused && activePause) {
    return `Em pausa até ${formatLocalDateShort(activePause.end, false)}.`;
  }
  if (!plan || !currentRound) return '';

  const { goal, metDays, failedDays } = currentRound;

  if (failedDays === 0) {
    if (goal >= plan.maxGoal) {
      return `Teto de ${plan.maxGoal}/dia mantido.`;
    }
    const remainingPerfectDays = Math.max(plan.roundDays - metDays, 0);
    if (remainingPerfectDays === 0) {
      return `Rodada perfeita! Próxima: ${nextGoalIfPerfect}/dia.`;
    }
    return remainingPerfectDays === 1
      ? `Falta 1 dia para ${nextGoalIfPerfect}/dia`
      : `Faltam ${remainingPerfectDays} dias para ${nextGoalIfPerfect}/dia`;
  }

  if (failedDays >= plan.demoteAfterFailures && goal > plan.baseGoal) {
    return `${failedDays} falhas: próxima volta para ${demoteGoal}/dia.`;
  }

  return `Meta de ${goal}/dia se repete na próxima.`;
}

function formatRoundDayTooltip(ymd, cell, isToday) {
  const dateObj = parseLocalDate(ymd);
  const weekday = dateObj ? SHORT_WEEKDAYS_PT[dateObj.getDay()] : '';
  const dateShort = formatLocalDateShort(ymd, false);

  if (!cell || cell.status === 'future') {
    return `${weekday}, ${dateShort}: dia futuro da rodada`;
  }
  if (cell.status === 'today-met') {
    return `${weekday}, ${dateShort} (hoje): ${cell.count} de ${cell.goal} abordagens, meta batida`;
  }
  if (cell.status === 'today-pending') {
    const remaining = Math.max((cell.goal || 0) - cell.count, 0);
    return `${weekday}, ${dateShort} (hoje): ${cell.count} de ${cell.goal} abordagens, faltam ${remaining}`;
  }
  if (cell.status === 'met') {
    return `${weekday}, ${dateShort}: ${cell.count} de ${cell.goal} abordagens, meta batida`;
  }
  if (cell.status === 'paused') {
    return `${weekday}, ${dateShort}: pausa (${cell.count} abordagens, não conta na meta)`;
  }
  if (cell.status === 'missed') {
    return `${weekday}, ${dateShort}: ${cell.count} de ${cell.goal} abordagens, meta não batida`;
  }
  const suffix = isToday ? ' (hoje)' : '';
  return `${weekday}, ${dateShort}${suffix}: ${cell.count} abordagens`;
}

export function TodayGoalVisual({
  approachGoalProgress,
  challenge,
  onGoToTriage,
  onOpenFullHeatmap,
}) {
  const dailyGoal = Number(approachGoalProgress?.dailyGoal) || 0;
  const weeklyGoal = Number(approachGoalProgress?.weeklyGoal) || 0;
  const todayCount = Number(approachGoalProgress?.todayCount) || 0;
  const dailyRemaining = Number(approachGoalProgress?.dailyRemaining) || 0;
  const dailyMet = Boolean(approachGoalProgress?.dailyMet);
  const weekCount = Number(approachGoalProgress?.weekCount) || 0;
  const weeklyRemaining = Number(approachGoalProgress?.weeklyRemaining) || 0;
  const weeklyMet = Boolean(approachGoalProgress?.weeklyMet);

  const isChallengeActive = Boolean(challenge?.active);
  const extras = dailyGoal > 0 ? Math.max(todayCount - dailyGoal, 0) : 0;

  const slotGroups = useMemo(() => {
    if (dailyGoal <= 0) return [];
    const groups = [];
    for (let start = 0; start < dailyGoal; start += 5) {
      const count = Math.min(5, dailyGoal - start);
      const slots = Array.from({ length: count }, (_, idx) => start + idx);
      groups.push(slots);
    }
    return groups;
  }, [dailyGoal]);

  const roundDays = useMemo(() => {
    if (!isChallengeActive || !challenge?.currentRound || !challenge?.plan) return [];
    const cellMap = new Map();
    for (const week of challenge.weeks || []) {
      for (const day of week.days || []) {
        cellMap.set(day.date, day);
      }
    }

    const { start, dates } = challenge.currentRound;
    const total = challenge.plan.roundDays || 7;
    const roundDateList =
      Array.isArray(dates) && dates.length > 0
        ? dates
        : Array.from({ length: total }, (_, offset) => addLocalDays(start, offset));

    return roundDateList.map((ymd) => {
      const cell = cellMap.get(ymd) || null;
      const dateObj = parseLocalDate(ymd);
      const weekdayLabel = dateObj ? SHORT_WEEKDAYS_PT[dateObj.getDay()] : '';
      const isToday = ymd === challenge.todayYmd;
      const status = cell?.status || (ymd > challenge.todayYmd ? 'future' : 'missed');
      const level = cell?.level ?? 0;

      return {
        ymd,
        cell,
        weekdayLabel,
        isToday,
        status,
        level,
        isFuture: status === 'future',
        isPaused: status === 'paused',
        isMet: status === 'met' || status === 'today-met',
        isMissed: status === 'missed',
        tooltip: formatRoundDayTooltip(ymd, cell, isToday),
      };
    });
  }, [isChallengeActive, challenge]);

  if (dailyGoal === 0 && weeklyGoal === 0 && !isChallengeActive) {
    return null;
  }

  const slotSizeClass = getSlotSizeClass(dailyGoal);
  const showTwoColumns = isChallengeActive;
  const roundSummary = isChallengeActive ? getRoundSummaryText(challenge) : '';

  return (
    <div
      className={`border-t border-brand-stone/60 pt-3 ${
        showTwoColumns
          ? 'grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-6'
          : 'space-y-2.5'
      }`}
    >
      {/* Coluna esquerda: Blocos do dia (1 quadrado = 1 abordagem) */}
      <div className="min-w-0 space-y-2">
        {dailyGoal > 0 ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-2">
                {dailyMet ? (
                  <>
                    <span className="inline-flex items-center rounded-[4px] border border-[#C5E3D1] bg-[#E8F4ED] px-2 py-0.5 font-semibold text-[#1D6A40]">
                      Meta de hoje batida ({todayCount}/{dailyGoal})
                    </span>
                    {extras > 0 ? (
                      <span className="inline-flex items-center rounded-[4px] bg-[#165434] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                        +{extras} {extras === 1 ? 'extra' : 'extras'}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <>
                    <span className="text-brand-graphite">
                      <strong className="font-semibold text-brand-accent">
                        {dailyRemaining === 1
                          ? 'Falta 1 abordagem'
                          : `Faltam ${dailyRemaining} abordagens`}
                      </strong>{' '}
                      para bater a meta de hoje.
                    </span>
                    {onGoToTriage ? (
                      <button
                        type="button"
                        onClick={onGoToTriage}
                        className="font-semibold text-brand-black underline-offset-2 hover:underline cursor-pointer"
                      >
                        Ir para Triagem
                      </button>
                    ) : null}
                  </>
                )}
              </div>

              {weeklyGoal > 0 ? (
                <span
                  className={`tabular-nums ${
                    weeklyMet ? 'font-semibold text-[#1D6A40]' : 'text-brand-muted'
                  }`}
                >
                  Semana (seg a dom):{' '}
                  <strong className="text-brand-black">
                    {weekCount} / {weeklyGoal}
                  </strong>
                  {weeklyMet ? ' (batida)' : ` (faltam ${weeklyRemaining})`}
                </span>
              ) : null}
            </div>

            <div
              role="progressbar"
              aria-label="Progresso da meta diária de abordagens"
              aria-valuenow={todayCount}
              aria-valuemin={0}
              aria-valuemax={dailyGoal}
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 py-0.5"
            >
              {slotGroups.map((group, groupIdx) => (
                <div
                  key={`group-${groupIdx}`}
                  className="inline-flex items-center gap-[3px]"
                >
                  {group.map((slotIndex) => {
                    const isFilled = slotIndex < todayCount;
                    const isNext = !dailyMet && slotIndex === todayCount;
                    return (
                      <span
                        key={slotIndex}
                        aria-hidden="true"
                        title={`Abordagem ${slotIndex + 1} de ${dailyGoal}${
                          isFilled ? ' (concluída)' : ' (pendente)'
                        }`}
                        className={[
                          slotSizeClass,
                          'inline-block transition-colors duration-200',
                          isFilled
                            ? 'bg-[#237A4B] border border-[#1D6A40]'
                            : isNext
                              ? 'bg-[#EDE8DF] border border-dashed border-brand-graphite/45'
                              : 'bg-[#EDE8DF] border border-brand-stone/80',
                        ].join(' ')}
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="tabular-nums text-brand-muted text-pretty">
                {extras > 0
                  ? `${todayCount} de ${dailyGoal} abordagens hoje (+${extras} acima da meta)`
                  : `${todayCount} de ${dailyGoal} abordagens hoje`}
              </span>

              {!isChallengeActive && onOpenFullHeatmap ? (
                <button
                  type="button"
                  onClick={onOpenFullHeatmap}
                  className="inline-flex items-center gap-0.5 font-semibold text-brand-accent hover:underline cursor-pointer"
                >
                  <span>Ver mapa completo</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              ) : null}
            </div>
          </>
        ) : weeklyGoal > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <span
              className={`tabular-nums ${
                weeklyMet ? 'font-semibold text-[#1D6A40]' : 'text-brand-muted'
              }`}
            >
              Semana (seg a dom):{' '}
              <strong className="text-brand-black">
                {weekCount} / {weeklyGoal}
              </strong>
              {weeklyMet ? ' (batida)' : ` (faltam ${weeklyRemaining})`}
            </span>
          </div>
        ) : null}
      </div>

      {/* Coluna direita: Mini-sequência dos 7 dias da rodada atual */}
      {isChallengeActive ? (
        <div className="border-t border-brand-stone/60 pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6 space-y-2 shrink-0">
          {challenge.currentRound ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 text-[12px]">
                <span className="font-semibold text-brand-black text-balance">
                  Rodada {challenge.currentRound.index}
                </span>
                <span className="inline-flex items-center gap-1 rounded-[5px] border border-brand-stone bg-brand-ivory/70 px-2 py-0.5 text-[11px] font-semibold text-brand-black tabular-nums">
                  <Flame className="h-3 w-3 text-brand-accent" strokeWidth={2} />
                  <span>
                    {challenge.currentStreak}{' '}
                    {challenge.currentStreak === 1 ? 'dia seguido' : 'dias seguidos'}
                  </span>
                </span>
              </div>

              <div
                className="flex items-start gap-1.5 py-0.5"
                role="list"
                aria-label={`Dias da rodada ${challenge.currentRound.index}`}
              >
                {roundDays.map((day) => (
                  <div
                    key={day.ymd}
                    role="listitem"
                    className="flex flex-col items-center gap-1"
                    title={day.tooltip}
                  >
                    <span
                      aria-label={day.tooltip}
                      style={
                        day.isFuture
                          ? undefined
                          : day.isPaused
                            ? {
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, #EDE8DF 0 3px, #F7F3EC 3px 6px)',
                              }
                            : { backgroundColor: LEVEL_COLORS[day.level] || LEVEL_COLORS[0] }
                      }
                      className={[
                        'relative flex h-[24px] w-[24px] items-center justify-center rounded-[4px]',
                        day.isFuture ? 'bg-transparent border border-dashed border-brand-stone' : '',
                        day.isToday ? 'ring-2 ring-brand-black ring-offset-1 z-10' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {day.isMet ? (
                        <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} aria-hidden="true" />
                      ) : null}
                      {day.isMissed ? (
                        <span
                          aria-hidden="true"
                          className="absolute -top-[2px] -right-[2px] h-[5px] w-[5px] rounded-full bg-[#B42318] ring-1 ring-white"
                        />
                      ) : null}
                    </span>
                    <span
                      className={`text-[10px] leading-none ${
                        day.isToday ? 'font-bold text-brand-black' : 'text-brand-muted'
                      }`}
                    >
                      {day.weekdayLabel}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px]">
                <span className="text-brand-muted text-pretty">{roundSummary}</span>
                {onOpenFullHeatmap ? (
                  <button
                    type="button"
                    onClick={onOpenFullHeatmap}
                    className="inline-flex items-center gap-0.5 font-semibold text-brand-accent hover:underline cursor-pointer shrink-0"
                  >
                    <span>Ver mapa completo</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="space-y-1.5 text-[12px]">
              <p className="text-brand-muted text-pretty">
                {challenge.todayPaused && challenge.activePause
                  ? `Em pausa até ${formatLocalDateShort(challenge.activePause.end, false)}.`
                  : `Desafio começa em ${formatLocalDateShort(challenge.plan.startDate, false)} (${challenge.plan.baseGoal}/dia).`}
              </p>
              {onOpenFullHeatmap ? (
                <button
                  type="button"
                  onClick={onOpenFullHeatmap}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-brand-accent hover:underline cursor-pointer"
                >
                  <span>Ver mapa completo</span>
                  <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
