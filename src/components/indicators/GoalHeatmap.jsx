import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, PauseCircle, Target } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { formatLocalDateShort, getLocalDateString, parseLocalDate } from '../../domain/dates.js';

const LABEL_COL = 28;
const GAP = 3;
const TARGET_STEP = 24;

const LEVEL_COLORS = ['#EDE8DF', '#D6EBDD', '#9CCBAE', '#237A4B', '#165434'];
const WEEKDAY_LABELS = [
  { index: 0, text: 'Seg', visible: true },
  { index: 1, text: 'Ter', visible: false },
  { index: 2, text: 'Qua', visible: true },
  { index: 3, text: 'Qui', visible: false },
  { index: 4, text: 'Sex', visible: true },
  { index: 5, text: 'Sáb', visible: false },
  { index: 6, text: 'Dom', visible: false },
];

const SHORT_WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SHORT_MONTHS_PT = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
];

function formatCellTooltip(day) {
  const dateObj = parseLocalDate(day.date);
  const weekday = dateObj ? SHORT_WEEKDAYS_PT[dateObj.getDay()] : '';
  const dateShort = formatLocalDateShort(day.date, false);
  const approachWord = day.count === 1 ? 'abordagem' : 'abordagens';

  if (day.status === 'future') {
    return `${weekday}, ${dateShort}: dia futuro`;
  }
  if (day.status === 'before-start') {
    return `${weekday}, ${dateShort}: ${day.count} ${approachWord} (antes do desafio)`;
  }
  if (day.status === 'paused') {
    return `${weekday}, ${dateShort}: pausa (${day.count} ${approachWord}, não conta na meta)`;
  }
  if (day.status === 'today-met') {
    return `${weekday}, ${dateShort} (hoje): ${day.count} de ${day.goal} abordagens, meta batida`;
  }
  if (day.status === 'today-pending') {
    const remaining = Math.max((day.goal || 0) - day.count, 0);
    return `${weekday}, ${dateShort} (hoje): ${day.count} de ${day.goal} abordagens, faltam ${remaining}`;
  }
  if (day.status === 'met') {
    return `${weekday}, ${dateShort}: ${day.count} de ${day.goal} abordagens, meta batida`;
  }
  return `${weekday}, ${dateShort}: ${day.count} de ${day.goal} abordagens, meta não batida`;
}

function getRoundStatusMessage(challenge) {
  const { plan, currentRound, nextGoalIfPerfect, demoteGoal } = challenge;
  if (!plan || !currentRound) return '';

  const { goal, failedDays } = currentRound;

  if (failedDays === 0) {
    if (goal >= plan.maxGoal) {
      return `Você está no teto de ${plan.maxGoal} por dia. Mantenha a sequência.`;
    }
    return `Bata todos os ${plan.roundDays} dias para subir para ${nextGoalIfPerfect} por dia.`;
  }

  if (failedDays >= plan.demoteAfterFailures) {
    if (goal > plan.baseGoal) {
      return `${failedDays} falhas nesta rodada: a meta volta para ${demoteGoal} na próxima.`;
    }
    return `Você já está na meta inicial de ${plan.baseGoal} por dia. Ela se mantém na próxima rodada.`;
  }

  let message = `Esta rodada não sobe de nível. A meta de ${goal} se repete na próxima.`;
  if (failedDays === plan.demoteAfterFailures - 1 && goal > plan.baseGoal) {
    message += ` Mais 1 falha e a meta volta para ${demoteGoal}.`;
  }
  return message;
}

export function GoalHeatmap({ challenge, onSelectDate, onStartChallenge }) {
  const scrollRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const allWeeks = useMemo(() => challenge?.weeks || [], [challenge?.weeks]);
  const hasChallenge = Boolean(challenge);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;

    const updateWidth = () => {
      setContainerWidth(el.clientWidth || 0);
    };

    updateWidth();

    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        setContainerWidth(entry.contentRect.width);
      } else {
        updateWidth();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasChallenge]);

  const visibleWeeks = useMemo(() => {
    if (allWeeks.length === 0) return allWeeks;
    if (containerWidth <= 0) return allWeeks;
    const rawCount = Math.floor((containerWidth - LABEL_COL - 6 + GAP) / TARGET_STEP);
    const clampedCount = Math.max(8, Math.min(allWeeks.length, rawCount));
    return allWeeks.slice(-clampedCount);
  }, [allWeeks, containerWidth]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [visibleWeeks.length]);

  const monthLabels = useMemo(() => {
    let lastMonth = -1;
    return visibleWeeks.map((week, idx) => {
      const monthDay =
        week.days.find((d) => d.date.endsWith('-01')) ||
        (idx === 0 ? week.days[0] : null);
      if (!monthDay) return '';
      const dateObj = parseLocalDate(monthDay.date);
      if (!dateObj) return '';
      const month = dateObj.getMonth();
      if (month === lastMonth) return '';
      lastMonth = month;
      return SHORT_MONTHS_PT[month];
    });
  }, [visibleWeeks]);

  if (!challenge) return null;

  const {
    active,
    plan,
    todayYmd: challengeTodayYmd,
    currentStreak,
    bestStreak,
    currentRound,
    todayGoal,
    todayRemaining,
    todayMet,
    todayPaused,
    activePause,
    resumeDate,
  } = challenge;
  const resolvedTodayYmd = challengeTodayYmd || getLocalDateString();
  const roundMessage = active ? getRoundStatusMessage(challenge) : '';
  const evaluatedDays = currentRound ? currentRound.metDays + currentRound.failedDays : 0;

  return (
    <section
      aria-label="Sequência da meta"
      className="rounded-[8px] border border-brand-stone bg-brand-white p-4 sm:p-5 space-y-4"
    >
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-1.5 min-w-0">
          <h2 className="font-heading text-[15px] font-bold text-brand-black text-balance">
            Sequência da meta
          </h2>

          {active ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1 rounded-[5px] border border-brand-stone bg-brand-ivory/70 px-2 py-1 font-semibold text-brand-black tabular-nums">
                  <Flame className="h-3.5 w-3.5 text-brand-accent" strokeWidth={2} />
                  <span>
                    {currentStreak} {currentStreak === 1 ? 'dia seguido' : 'dias seguidos'}
                  </span>
                </span>

                <span className="inline-flex items-center rounded-[5px] border border-brand-stone bg-brand-white px-2 py-1 font-medium text-brand-graphite tabular-nums">
                  Recorde: {bestStreak}
                </span>

                {todayPaused && activePause ? (
                  <span className="inline-flex items-center gap-1 rounded-[5px] border border-brand-stone bg-brand-ivory/70 px-2 py-1 font-semibold text-brand-graphite tabular-nums">
                    <PauseCircle className="h-3.5 w-3.5 text-brand-muted" strokeWidth={1.75} />
                    <span>Pausa até {formatLocalDateShort(activePause.end, false)}</span>
                  </span>
                ) : (
                  <span
                    className={`inline-flex items-center gap-1 rounded-[5px] border px-2 py-1 font-semibold tabular-nums ${
                      todayMet
                        ? 'border-[#C5E3D1] bg-[#ECF6F0] text-[#237A4B]'
                        : 'border-brand-stone bg-brand-white text-brand-black'
                    }`}
                  >
                    {todayMet ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.25} />
                    ) : (
                      <Target className="h-3.5 w-3.5 text-brand-muted" strokeWidth={1.75} />
                    )}
                    <span>
                      Meta de hoje: {todayGoal}{' '}
                      {todayMet ? '(batida)' : `(faltam ${todayRemaining})`}
                    </span>
                  </span>
                )}
              </div>

              {currentRound ? (
                <div className="space-y-0.5 text-[12px]">
                  <p className="font-medium text-brand-graphite tabular-nums text-pretty">
                    Rodada {currentRound.index} · dia {currentRound.dayInRound} de{' '}
                    {plan.roundDays} · {currentRound.metDays} de {evaluatedDays}{' '}
                    {evaluatedDays === 1 ? 'dia avaliado batido' : 'dias avaliados batidos'}
                  </p>
                  {todayPaused && activePause && resumeDate ? (
                    <p className="text-brand-muted text-pretty">
                      Período de pausa de {formatLocalDateShort(activePause.start, false)} a{' '}
                      {formatLocalDateShort(activePause.end, false)}: não conta na meta nem quebra
                      a sequência. A contagem volta em {formatLocalDateShort(resumeDate, false)} com
                      meta de {todayGoal}.
                    </p>
                  ) : roundMessage ? (
                    <p className="text-brand-muted text-pretty">{roundMessage}</p>
                  ) : null}
                </div>
              ) : todayPaused && activePause && resumeDate ? (
                <p className="text-[12px] text-brand-muted text-pretty">
                  Período de pausa de {formatLocalDateShort(activePause.start, false)} a{' '}
                  {formatLocalDateShort(activePause.end, false)}: não conta na meta nem quebra a
                  sequência. A contagem volta em {formatLocalDateShort(resumeDate, false)} com meta
                  de {todayGoal}.
                </p>
              ) : (
                <p className="text-[12px] text-brand-muted text-pretty">
                  O desafio começa em {formatLocalDateShort(plan.startDate, false)} com meta de{' '}
                  {plan.baseGoal} abordagens por dia.
                </p>
              )}
            </>
          ) : (
            <p className="max-w-[68ch] text-[13px] text-brand-muted text-pretty">
              Ative o desafio progressivo: começa em 10 abordagens por dia, sobe 5 a cada rodada de
              7 dias perfeita, até 50.
            </p>
          )}
        </div>

        {!active && onStartChallenge ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={onStartChallenge}
            className="self-start shrink-0"
          >
            Iniciar desafio hoje
          </Button>
        ) : null}
      </div>

      {/* Grade estilo GitHub fluida */}
      <div
        ref={scrollRef}
        className="overflow-x-auto px-1 py-1.5"
        role="region"
        aria-label={`Mapa de calor das últimas ${visibleWeeks.length} semanas`}
      >
        <div className="flex flex-col gap-1 w-full">
          {/* Rótulos de mês */}
          <div className="flex items-end gap-1.5 w-full">
            <div className="w-7 shrink-0" aria-hidden="true" />
            <div className="flex flex-1 gap-[3px] min-w-0">
              {visibleWeeks.map((week, idx) => (
                <div
                  key={`month-${week.weekStart}`}
                  className="flex-1 min-w-[14px] text-[10px] leading-none text-brand-muted overflow-visible whitespace-nowrap"
                >
                  {monthLabels[idx]}
                </div>
              ))}
            </div>
          </div>

          {/* Corpo: rótulos de dia da semana + colunas de semanas */}
          <div className="flex gap-1.5 w-full">
            <div className="flex flex-col gap-[3px] w-7 shrink-0" aria-hidden="true">
              {WEEKDAY_LABELS.map((label) => (
                <div
                  key={label.index}
                  className="flex-1 flex items-center text-[10px] leading-none text-brand-muted"
                >
                  {label.visible ? label.text : ''}
                </div>
              ))}
            </div>

            <div className="flex flex-1 gap-[3px] min-w-0">
              {visibleWeeks.map((week) => (
                <div key={week.weekStart} className="flex flex-1 flex-col gap-[3px] min-w-0">
                  {week.days.map((day) => {
                    const isFuture = day.status === 'future';
                    const isToday =
                      day.status === 'today-met' ||
                      day.status === 'today-pending' ||
                      day.date === resolvedTodayYmd;
                    const isMet = day.status === 'met' || day.status === 'today-met';
                    const isPaused = day.status === 'paused';
                    const isBeforeStart = active && day.status === 'before-start';
                    const tooltip = formatCellTooltip(day);
                    const cellStyle = isFuture
                      ? { backgroundColor: 'transparent' }
                      : isPaused
                        ? {
                            backgroundImage:
                              'repeating-linear-gradient(135deg, #EDE8DF 0 3px, #F7F3EC 3px 6px)',
                          }
                        : { backgroundColor: LEVEL_COLORS[day.level] || LEVEL_COLORS[0] };

                    return (
                      <button
                        key={day.date}
                        type="button"
                        disabled={isFuture}
                        onClick={() => !isFuture && onSelectDate?.(day.date)}
                        title={tooltip}
                        aria-label={tooltip}
                        style={cellStyle}
                        className={[
                          'relative w-full min-w-[14px] aspect-square rounded-[3px] transition-transform flex items-center justify-center',
                          isFuture
                            ? 'border border-dashed border-brand-stone cursor-default'
                            : 'cursor-pointer hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-accent focus-visible:ring-offset-1',
                          isBeforeStart ? 'opacity-40' : '',
                          isToday ? 'ring-2 ring-brand-black ring-offset-1 z-10' : '',
                          day.roundStart && !isToday ? 'border-l border-brand-black/30' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {isMet ? (
                          <Check
                            aria-hidden="true"
                            className="h-[55%] w-[55%] text-white"
                            strokeWidth={3}
                          />
                        ) : null}
                        {day.streakBreak ? (
                          <span
                            aria-hidden="true"
                            className="absolute -top-[2px] -right-[2px] h-[5px] w-[5px] rounded-full bg-[#B42318] ring-1 ring-white"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Legenda */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-stone/60 pt-2.5 text-[11px] text-brand-muted">
        <span className="text-pretty">
          Considera todas as abordagens comprovadas, independente dos filtros acima.
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="inline-flex items-center gap-1">
            <span>Menos</span>
            <span className="inline-flex items-center gap-[2px]" aria-hidden="true">
              {LEVEL_COLORS.map((color, idx) => (
                <span
                  key={color}
                  style={{ backgroundColor: color }}
                  className={`h-[10px] w-[10px] rounded-[2px] ${idx === 0 ? 'border border-brand-stone/60' : ''}`}
                />
              ))}
            </span>
            <span>Mais</span>
          </span>

          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-flex h-[10px] w-[10px] items-center justify-center rounded-[2px] bg-[#237A4B] text-white"
            >
              <Check className="h-2 w-2" strokeWidth={3.5} />
            </span>
            <span>meta batida</span>
          </span>

          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-[6px] w-[6px] rounded-full bg-[#B42318]"
            />
            <span>quebra de sequência</span>
          </span>

          <span className="inline-flex items-center gap-1">
            <span
              aria-hidden="true"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(135deg, #EDE8DF 0 2px, #F7F3EC 2px 4px)',
              }}
              className="inline-block h-[10px] w-[10px] rounded-[2px] border border-brand-stone/60"
            />
            <span>pausa</span>
          </span>
        </div>
      </div>
    </section>
  );
}
