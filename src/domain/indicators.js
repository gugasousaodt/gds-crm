import { EVENT_TYPES } from './constants.js';
import {
  addLocalDays,
  diffLocalDays,
  getDateRangeForPeriod,
  getEventLocalDate,
  getLocalDateString,
  isValidLocalDate,
  parseLocalDate,
} from './dates.js';

function isDateInRange(ymd, start, end) {
  if (!ymd) return false;
  if (start && ymd < start) return false;
  if (end && ymd > end) return false;
  return true;
}

function getSaleAmountForContact(contact, contactEvents) {
  if (typeof contact.contractedValue === 'number' && Number.isFinite(contact.contractedValue)) {
    return contact.contractedValue;
  }
  const saleEvent = contactEvents.find(
    (ev) =>
      ev.type === EVENT_TYPES.SALE &&
      typeof ev.meta?.contractedValue === 'number' &&
      Number.isFinite(ev.meta.contractedValue)
  );
  return saleEvent ? saleEvent.meta.contractedValue : 0;
}

function getReceivedAmountForContact(contact) {
  if (typeof contact.receivedValue === 'number' && Number.isFinite(contact.receivedValue)) {
    return contact.receivedValue;
  }
  return 0;
}

function makeEmptyBucket(label) {
  return {
    label,
    approached: 0,
    responded: 0,
    interested: 0,
    previews: 0,
    proposals: 0,
    sales: 0,
    proposalSales: 0,
    contractedValue: 0,
    receivedValue: 0,
  };
}

/**
 * Calcula indicadores por coorte de primeira abordagem no período selecionado.
 * Cada lead é contado uma única vez por marco, incluindo resultados posteriores dessa mesma coorte.
 * Eventos legados sem data comprovada (dateProven === false) ficam fora dos cálculos por período.
 */
export function computeIndicators(
  contacts,
  events,
  {
    periodKey = '30d',
    customStart = '',
    customEnd = '',
    niche = '',
    channel = '',
    todayYmd = getLocalDateString(),
  } = {}
) {
  const range = getDateRangeForPeriod(periodKey, customStart, customEnd, todayYmd);

  // Agrupa eventos comprovados por contato
  const provenEventsByContact = new Map();
  let unprovenLegacyEventsCount = 0;

  for (const ev of events) {
    if (!ev.dateProven || !ev.occurredAt) {
      unprovenLegacyEventsCount += 1;
      continue;
    }
    const list = provenEventsByContact.get(ev.contactId) || [];
    list.push(ev);
    provenEventsByContact.set(ev.contactId, list);
  }

  const filteredContacts = contacts.filter((c) => {
    if (niche && (c.niche || 'Não informado') !== niche) return false;
    if (channel && (c.approachChannel || 'Não informado') !== channel) return false;
    return true;
  });

  const totals = makeEmptyBucket('Total');
  const byNicheMap = new Map();
  const byChannelMap = new Map();
  let directSalesWithoutApproachInPeriod = 0;

  for (const contact of filteredContacts) {
    const contactEvents = provenEventsByContact.get(contact.id) || [];

    // Encontra a primeira abordagem comprovada deste lead
    let earliestApproachDate = null;
    let earliestSaleDate = null;
    const milestones = new Set();

    for (const ev of contactEvents) {
      const localDate = getEventLocalDate(ev.occurredAt);
      if (!localDate) continue;

      if (ev.type === EVENT_TYPES.FIRST_APPROACH) {
        if (!earliestApproachDate || localDate < earliestApproachDate) {
          earliestApproachDate = localDate;
        }
      }
      if (ev.type === EVENT_TYPES.SALE) {
        if (!earliestSaleDate || localDate < earliestSaleDate) {
          earliestSaleDate = localDate;
        }
      }
      milestones.add(ev.type);
    }

    if (!earliestApproachDate) {
      if (earliestSaleDate && isDateInRange(earliestSaleDate, range.start, range.end)) {
        directSalesWithoutApproachInPeriod += 1;
      }
      continue;
    }

    if (!isDateInRange(earliestApproachDate, range.start, range.end)) {
      continue;
    }

    const hasResponse = milestones.has(EVENT_TYPES.RESPONSE);
    const hasInterest = milestones.has(EVENT_TYPES.INTEREST);
    const hasPreview = milestones.has(EVENT_TYPES.PREVIEW_SENT);
    const hasProposal = milestones.has(EVENT_TYPES.PROPOSAL_SENT);
    const hasSale = milestones.has(EVENT_TYPES.SALE);
    // Venda direta sem proposta entra na conversão total, mas fica fora de fechamento de propostas
    const hasProposalAndSale = hasProposal && hasSale;
    const contracted = hasSale ? getSaleAmountForContact(contact, contactEvents) : 0;
    const received = hasSale ? getReceivedAmountForContact(contact) : 0;

    const applyToBucket = (bucket) => {
      bucket.approached += 1;
      if (hasResponse) bucket.responded += 1;
      if (hasInterest) bucket.interested += 1;
      if (hasPreview) bucket.previews += 1;
      if (hasProposal) bucket.proposals += 1;
      if (hasSale) bucket.sales += 1;
      if (hasProposalAndSale) bucket.proposalSales += 1;
      bucket.contractedValue += contracted;
      bucket.receivedValue += received;
    };

    applyToBucket(totals);

    const nicheKey = (contact.niche || '').trim() || 'Não informado';
    if (!byNicheMap.has(nicheKey)) byNicheMap.set(nicheKey, makeEmptyBucket(nicheKey));
    applyToBucket(byNicheMap.get(nicheKey));

    const channelKey = (contact.approachChannel || '').trim() || 'Não informado';
    if (!byChannelMap.has(channelKey)) byChannelMap.set(channelKey, makeEmptyBucket(channelKey));
    applyToBucket(byChannelMap.get(channelKey));
  }

  const sortBuckets = (map) =>
    Array.from(map.values()).sort((a, b) => {
      if (b.approached !== a.approached) return b.approached - a.approached;
      if (b.sales !== a.sales) return b.sales - a.sales;
      return a.label.localeCompare(b.label, 'pt-BR');
    });

  return {
    range,
    totals,
    rates: {
      response: {
        numerator: totals.responded,
        denominator: totals.approached,
      },
      proposal: {
        numerator: totals.proposals,
        denominator: totals.approached,
      },
      proposalClose: {
        numerator: totals.proposalSales,
        denominator: totals.proposals,
      },
      totalConversion: {
        numerator: totals.sales,
        denominator: totals.approached,
      },
    },
    byNiche: sortBuckets(byNicheMap),
    byChannel: sortBuckets(byChannelMap),
    unprovenLegacyEventsCount,
    directSalesWithoutApproachInPeriod,
  };
}

const TRACKED_ACTIVITY_TYPES = new Set([
  EVENT_TYPES.FIRST_APPROACH,
  EVENT_TYPES.FOLLOWUP_1,
  EVENT_TYPES.FOLLOWUP_2,
  EVENT_TYPES.BREAK_UP,
  EVENT_TYPES.ACTION_COMPLETED,
  EVENT_TYPES.STAGE_CHANGE,
  EVENT_TYPES.RESPONSE,
  EVENT_TYPES.INTEREST,
  EVENT_TYPES.PREVIEW_SENT,
  EVENT_TYPES.PROPOSAL_SENT,
  EVENT_TYPES.SALE,
  EVENT_TYPES.CLOSED_LOST,
  EVENT_TYPES.CLOSED_ENDED,
]);

function normalizeStageLabel(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function classifyStageChangeEvent(ev) {
  const stageText = normalizeStageLabel(ev.meta?.toStage || ev.summary || '');
  if (
    stageText.includes('follow') ||
    stageText.includes('break up') ||
    stageText.includes('breakup') ||
    stageText.includes('retomada') ||
    stageText.includes('retorno')
  ) {
    return 'followup';
  }
  if (
    stageText.includes('negocia') ||
    stageText.includes('conversa') ||
    stageText.includes('interess') ||
    stageText.includes('responde')
  ) {
    return 'response';
  }
  return 'other';
}

function makeEmptyDayActivity(dateYmd) {
  return {
    date: dateYmd,
    approaches: 0,
    followups: 0,
    responses: 0,
    previews: 0,
    proposals: 0,
    sales: 0,
    closures: 0,
    totalActions: 0,
    rawEventsCount: 0,
    items: [],
  };
}

function makeDayActivitySets() {
  return {
    approachContacts: new Set(),
    followupContacts: new Set(),
    responseContacts: new Set(),
    previewContacts: new Set(),
    proposalContacts: new Set(),
    saleContacts: new Set(),
    closureContacts: new Set(),
    activeContacts: new Set(),
  };
}

/**
 * Agrupa o volume operacional de atividades executadas dia a dia (abordagens, follow-ups concluídos,
 * respostas, prévias, propostas, vendas e encerramentos) a partir dos eventos comprovados do CRM.
 * Reagendamentos e mudanças de etapa administrativas ficam de fora da contagem.
 * Encerramentos (descartes) aparecem em `closures` e no histórico do dia, mas não somam em `totalActions`.
 * Cada categoria e o total diário são deduplicados por contato na mesma data, preservando os registros em `items`.
 */
export function computeDailyActivity(
  contacts = [],
  events = [],
  {
    periodKey = '30d',
    customStart = '',
    customEnd = '',
    niche = '',
    channel = '',
    todayYmd = getLocalDateString(),
  } = {}
) {
  const range = getDateRangeForPeriod(periodKey, customStart, customEnd, todayYmd);
  const contactsMap = new Map(contacts.map((c) => [c.id, c]));

  const byDateMap = new Map();

  for (const ev of events) {
    if (!ev.dateProven || !ev.occurredAt) continue;
    if (!TRACKED_ACTIVITY_TYPES.has(ev.type)) continue;

    const localDate = getEventLocalDate(ev.occurredAt);
    if (!localDate || !isDateInRange(localDate, range.start, range.end)) continue;

    const contact = contactsMap.get(ev.contactId) || null;
    if (niche) {
      const contactNiche = (contact?.niche || '').trim() || 'Não informado';
      if (contactNiche !== niche) continue;
    }
    if (channel) {
      const contactChannel = (contact?.approachChannel || '').trim() || 'Não informado';
      if (contactChannel !== channel) continue;
    }

    if (ev.type === EVENT_TYPES.STAGE_CHANGE && classifyStageChangeEvent(ev) === 'other') {
      continue;
    }

    if (!byDateMap.has(localDate)) {
      byDateMap.set(localDate, {
        date: localDate,
        sets: makeDayActivitySets(),
        items: [],
      });
    }
    const dayEntry = byDateMap.get(localDate);
    const { sets } = dayEntry;
    const contactKey = ev.contactId || ev.id;

    let countsAsActive = true;
    if (ev.type === EVENT_TYPES.FIRST_APPROACH) sets.approachContacts.add(contactKey);
    else if (
      ev.type === EVENT_TYPES.ACTION_COMPLETED ||
      ev.type === EVENT_TYPES.FOLLOWUP_1 ||
      ev.type === EVENT_TYPES.FOLLOWUP_2 ||
      ev.type === EVENT_TYPES.BREAK_UP
    ) {
      sets.followupContacts.add(contactKey);
    } else if (ev.type === EVENT_TYPES.STAGE_CHANGE) {
      const kind = classifyStageChangeEvent(ev);
      if (kind === 'followup') sets.followupContacts.add(contactKey);
      else if (kind === 'response') sets.responseContacts.add(contactKey);
    } else if (ev.type === EVENT_TYPES.RESPONSE || ev.type === EVENT_TYPES.INTEREST) {
      sets.responseContacts.add(contactKey);
    } else if (ev.type === EVENT_TYPES.PREVIEW_SENT) sets.previewContacts.add(contactKey);
    else if (ev.type === EVENT_TYPES.PROPOSAL_SENT) sets.proposalContacts.add(contactKey);
    else if (ev.type === EVENT_TYPES.SALE) sets.saleContacts.add(contactKey);
    else if (ev.type === EVENT_TYPES.CLOSED_LOST || ev.type === EVENT_TYPES.CLOSED_ENDED) {
      sets.closureContacts.add(contactKey);
      countsAsActive = false;
    }

    if (countsAsActive) {
      sets.activeContacts.add(contactKey);
    }
    dayEntry.items.push({ event: ev, contact });
  }

  const totals = makeEmptyDayActivity('total');

  const days = Array.from(byDateMap.values())
    .map(({ date, sets, items }) => {
      const day = {
        date,
        approaches: sets.approachContacts.size,
        followups: sets.followupContacts.size,
        responses: sets.responseContacts.size,
        previews: sets.previewContacts.size,
        proposals: sets.proposalContacts.size,
        sales: sets.saleContacts.size,
        closures: sets.closureContacts.size,
        totalActions: sets.activeContacts.size,
        rawEventsCount: items.length,
        items: items.sort((a, b) =>
          String(b.event.occurredAt || '').localeCompare(String(a.event.occurredAt || ''))
        ),
      };

      totals.approaches += day.approaches;
      totals.followups += day.followups;
      totals.responses += day.responses;
      totals.previews += day.previews;
      totals.proposals += day.proposals;
      totals.sales += day.sales;
      totals.closures += day.closures;
      totals.totalActions += day.totalActions;
      totals.rawEventsCount += day.rawEventsCount;

      return day;
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const activeDays = days.filter((d) => d.totalActions > 0).length;
  const avgActionsPerActiveDay = activeDays > 0 ? totals.totalActions / activeDays : 0;

  return {
    range,
    totals,
    days,
    activeDays,
    avgActionsPerActiveDay,
  };
}

export function computeTodayActivitySummary(
  contacts = [],
  events = [],
  todayYmd = getLocalDateString()
) {
  const result = computeDailyActivity(contacts, events, {
    periodKey: 'today',
    todayYmd,
  });
  return result.days[0] || makeEmptyDayActivity(todayYmd);
}

/**
 * Retorna o intervalo segunda-feira a domingo da semana contendo todayYmd.
 */
export function getWeekRangeMondayToSunday(todayYmd = getLocalDateString()) {
  const date = parseLocalDate(todayYmd) || new Date();
  const dayOfWeek = date.getDay(); // 0 domingo, 1 segunda, ..., 6 sábado
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = addLocalDays(todayYmd, diffToMonday);
  const end = addLocalDays(start, 6);
  return { start, end };
}

export function computeApproachGoalProgress(
  contacts = [],
  events = [],
  { dailyGoal = 0, weeklyGoal = 0, todayYmd = getLocalDateString() } = {}
) {
  const cleanDailyGoal = Math.max(0, Math.round(Number(dailyGoal) || 0));
  const cleanWeeklyGoal = Math.max(0, Math.round(Number(weeklyGoal) || 0));

  const todaySummary = computeTodayActivitySummary(contacts, events, todayYmd);
  const weekRange = getWeekRangeMondayToSunday(todayYmd);
  const weekActivity = computeDailyActivity(contacts, events, {
    periodKey: 'custom',
    customStart: weekRange.start,
    customEnd: weekRange.end,
    todayYmd,
  });

  const todayCount = todaySummary.approaches;
  const weekCount = weekActivity.totals.approaches;

  const dailyRemaining = Math.max(cleanDailyGoal - todayCount, 0);
  const weeklyRemaining = Math.max(cleanWeeklyGoal - weekCount, 0);

  return {
    dailyGoal: cleanDailyGoal,
    weeklyGoal: cleanWeeklyGoal,
    todayCount,
    dailyRemaining,
    dailyMet: cleanDailyGoal > 0 && todayCount >= cleanDailyGoal,
    dailyPct: cleanDailyGoal > 0 ? Math.min(1, todayCount / cleanDailyGoal) : 0,
    weekCount,
    weeklyRemaining,
    weeklyMet: cleanWeeklyGoal > 0 && weekCount >= cleanWeeklyGoal,
    weeklyPct: cleanWeeklyGoal > 0 ? Math.min(1, weekCount / cleanWeeklyGoal) : 0,
    weekRange,
  };
}

const DEFAULT_CHALLENGE_PLAN = {
  baseGoal: 10,
  step: 5,
  maxGoal: 50,
  demoteAfterFailures: 4,
  roundDays: 7,
};

const MAX_PLAN_PAUSES = 50;

function toPositiveInt(value, fallback) {
  const num = Math.round(Number(value));
  return Number.isFinite(num) && num >= 1 ? num : fallback;
}

function computeHeatLevel(count, ratio) {
  if (!count || count <= 0) return 0;
  if (ratio < 0.5) return 1;
  if (ratio < 1) return 2;
  if (ratio < 1.5) return 3;
  return 4;
}

function normalizePlanPauses(rawPauses) {
  if (!Array.isArray(rawPauses)) return [];
  const valid = [];
  for (const item of rawPauses) {
    if (!item || typeof item !== 'object') continue;
    const rawStart = typeof item.start === 'string' ? item.start.trim() : '';
    const rawEnd = typeof item.end === 'string' ? item.end.trim() : '';
    if (!isValidLocalDate(rawStart) || !isValidLocalDate(rawEnd)) continue;
    if (rawStart <= rawEnd) {
      valid.push({ start: rawStart, end: rawEnd });
    } else {
      valid.push({ start: rawEnd, end: rawStart });
    }
  }
  valid.sort((a, b) => (a.start === b.start ? a.end.localeCompare(b.end) : a.start.localeCompare(b.start)));
  return valid.slice(0, MAX_PLAN_PAUSES);
}

/**
 * Retorna o período de pausa que cobre a data informada, ou null.
 */
export function getPauseForDate(plan, ymd) {
  if (!plan || !Array.isArray(plan.pauses) || !ymd) return null;
  for (const pause of plan.pauses) {
    if (pause && ymd >= pause.start && ymd <= pause.end) {
      return pause;
    }
  }
  return null;
}

/**
 * Informa se uma data está dentro de algum período de pausa do desafio.
 */
export function isDatePaused(plan, ymd) {
  return Boolean(getPauseForDate(plan, ymd));
}

/**
 * Normaliza a configuração do desafio progressivo de abordagens.
 * Retorna null se não houver plano válido com startDate.
 */
export function normalizeApproachGoalPlan(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const startDate = typeof raw.startDate === 'string' ? raw.startDate.trim() : '';
  if (!isValidLocalDate(startDate)) return null;

  const maxGoal = toPositiveInt(raw.maxGoal, DEFAULT_CHALLENGE_PLAN.maxGoal);
  const rawBaseGoal = toPositiveInt(raw.baseGoal, DEFAULT_CHALLENGE_PLAN.baseGoal);
  const baseGoal = Math.min(rawBaseGoal, maxGoal);
  const step = toPositiveInt(raw.step, DEFAULT_CHALLENGE_PLAN.step);
  const demoteAfterFailures = toPositiveInt(
    raw.demoteAfterFailures,
    DEFAULT_CHALLENGE_PLAN.demoteAfterFailures
  );
  const roundDays = toPositiveInt(raw.roundDays, DEFAULT_CHALLENGE_PLAN.roundDays);
  const pauses = normalizePlanPauses(raw.pauses);

  return {
    startDate,
    baseGoal,
    step,
    maxGoal,
    demoteAfterFailures,
    roundDays,
    pauses,
  };
}

/**
 * Calcula o desafio progressivo de abordagens e a grade de calor (heatmap) de segunda a domingo.
 * Ignora filtros de período, nicho e canal: considera sempre todas as abordagens comprovadas.
 */
export function computeApproachChallenge(
  contacts = [],
  events = [],
  rawPlan = null,
  { todayYmd = getLocalDateString(), weeks = 20, fallbackGoal = 10 } = {}
) {
  const plan = normalizeApproachGoalPlan(rawPlan);
  const safeWeeks = Math.max(1, Math.round(Number(weeks) || 20));
  const safeFallbackGoal = Math.max(1, Math.round(Number(fallbackGoal) || 10));

  const currentWeek = getWeekRangeMondayToSunday(todayYmd);
  const gridStart = addLocalDays(currentWeek.start, -(safeWeeks - 1) * 7);

  const queryStart =
    plan && plan.startDate < gridStart ? plan.startDate : gridStart;
  const queryEnd = todayYmd;

  const activity = computeDailyActivity(contacts, events, {
    periodKey: 'custom',
    customStart: queryStart,
    customEnd: queryEnd,
    todayYmd,
  });

  const countMap = new Map();
  for (const day of activity.days) {
    countMap.set(day.date, day.approaches);
  }

  const goalByDate = {};
  const rounds = [];
  const pausedDates = new Set();
  const roundStartDates = new Set();
  let currentRound = null;
  let todayGoal = 0;
  let currentStreak = 0;
  let bestStreak = 0;
  let activePause = null;
  let todayPaused = false;
  let resumeDate = null;

  if (plan) {
    activePause = getPauseForDate(plan, todayYmd);
    todayPaused = Boolean(activePause);
    resumeDate = activePause ? addLocalDays(activePause.end, 1) : null;

    if (plan.startDate > todayYmd) {
      todayGoal = plan.baseGoal;
    } else {
      let roundIndex = 1;
      let currentGoal = plan.baseGoal;
      let roundStart = null;
      let roundDates = [];
      let metDays = 0;
      let failedDays = 0;

      for (let d = plan.startDate; d <= todayYmd; d = addLocalDays(d, 1)) {
        if (isDatePaused(plan, d)) {
          pausedDates.add(d);
          continue;
        }

        if (roundStart === null) {
          roundStart = d;
          roundStartDates.add(d);
        }
        roundDates.push(d);
        goalByDate[d] = currentGoal;

        const count = countMap.get(d) || 0;
        if (d < todayYmd) {
          if (count >= currentGoal) metDays += 1;
          else failedDays += 1;
        } else if (count >= currentGoal) {
          metDays += 1;
        }

        if (roundDates.length === plan.roundDays && d < todayYmd) {
          let outcome = 'repeat';
          let nextGoal = currentGoal;
          if (metDays === plan.roundDays) {
            outcome = 'up';
            nextGoal = Math.min(currentGoal + plan.step, plan.maxGoal);
          } else if (failedDays >= plan.demoteAfterFailures) {
            outcome = 'down';
            nextGoal = Math.max(currentGoal - plan.step, plan.baseGoal);
          }

          rounds.push({
            index: roundIndex,
            start: roundStart,
            end: d,
            goal: currentGoal,
            metDays,
            failedDays,
            outcome,
          });

          currentGoal = nextGoal;
          roundIndex += 1;
          roundStart = null;
          roundDates = [];
          metDays = 0;
          failedDays = 0;
        }
      }

      if (roundStart !== null) {
        const projectedDates = [...roundDates];
        let cursor = roundDates[roundDates.length - 1];
        while (projectedDates.length < plan.roundDays) {
          cursor = addLocalDays(cursor, 1);
          if (isDatePaused(plan, cursor)) continue;
          projectedDates.push(cursor);
        }
        const roundEnd = projectedDates[projectedDates.length - 1];

        rounds.push({
          index: roundIndex,
          start: roundStart,
          end: roundEnd,
          goal: currentGoal,
          metDays,
          failedDays,
          outcome: 'in-progress',
        });

        currentRound = {
          index: roundIndex,
          start: roundStart,
          end: roundEnd,
          dates: projectedDates,
          dayInRound: roundDates.length,
          goal: currentGoal,
          metDays,
          failedDays,
        };
      }

      todayGoal = currentGoal;

      // Melhor sequência desde startDate (pausas não incrementam nem zeram)
      let run = 0;
      const totalDays = (diffLocalDays(plan.startDate, todayYmd) ?? -1) + 1;
      for (let i = 0; i < totalDays; i += 1) {
        const d = addLocalDays(plan.startDate, i);
        if (pausedDates.has(d)) continue;
        const goal = goalByDate[d] ?? plan.baseGoal;
        const count = countMap.get(d) || 0;
        if (count >= goal) {
          run += 1;
          if (run > bestStreak) bestStreak = run;
        } else if (d < todayYmd) {
          run = 0;
        }
      }

      // Sequência atual terminando hoje (se batido e não pausado) ou ontem
      const todayCountCheck = countMap.get(todayYmd) || 0;
      let cursor =
        !todayPaused && todayCountCheck >= (goalByDate[todayYmd] ?? todayGoal)
          ? todayYmd
          : addLocalDays(todayYmd, -1);

      while (cursor >= plan.startDate) {
        if (pausedDates.has(cursor) || isDatePaused(plan, cursor)) {
          cursor = addLocalDays(cursor, -1);
          continue;
        }
        const goal = goalByDate[cursor] ?? plan.baseGoal;
        const count = countMap.get(cursor) || 0;
        if (count >= goal) {
          currentStreak += 1;
          cursor = addLocalDays(cursor, -1);
        } else {
          break;
        }
      }
    }
  }

  const todayCount = countMap.get(todayYmd) || 0;
  const todayRemaining = plan && !todayPaused ? Math.max(todayGoal - todayCount, 0) : 0;
  const todayMet = plan && !todayPaused ? todayCount >= todayGoal : false;
  const activeGoalForNext = currentRound ? currentRound.goal : todayGoal;
  const nextGoalIfPerfect = plan
    ? Math.min(activeGoalForNext + plan.step, plan.maxGoal)
    : 0;
  const demoteGoal = plan
    ? Math.max(activeGoalForNext - plan.step, plan.baseGoal)
    : 0;

  const gridWeeks = [];
  for (let w = 0; w < safeWeeks; w += 1) {
    const weekStart = addLocalDays(gridStart, w * 7);
    const days = [];
    for (let dIdx = 0; dIdx < 7; dIdx += 1) {
      const date = addLocalDays(weekStart, dIdx);
      if (date > todayYmd) {
        days.push({
          date,
          count: 0,
          goal: null,
          ratio: 0,
          level: 0,
          status: 'future',
          streakBreak: false,
          roundStart: false,
        });
        continue;
      }

      const count = countMap.get(date) || 0;

      if (!plan || date < plan.startDate) {
        const refGoal = plan ? plan.baseGoal : safeFallbackGoal;
        const ratio = refGoal > 0 ? count / refGoal : 0;
        days.push({
          date,
          count,
          goal: null,
          ratio,
          level: computeHeatLevel(count, ratio),
          status: 'before-start',
          streakBreak: false,
          roundStart: false,
        });
        continue;
      }

      if (pausedDates.has(date) || isDatePaused(plan, date)) {
        const refGoal = plan.baseGoal;
        const ratio = refGoal > 0 ? count / refGoal : 0;
        days.push({
          date,
          count,
          goal: null,
          ratio,
          level: computeHeatLevel(count, ratio),
          status: 'paused',
          streakBreak: false,
          roundStart: false,
        });
        continue;
      }

      const goal = goalByDate[date] ?? plan.baseGoal;
      const ratio = goal > 0 ? count / goal : 0;
      const met = count >= goal;
      const isToday = date === todayYmd;
      const status = isToday
        ? met
          ? 'today-met'
          : 'today-pending'
        : met
          ? 'met'
          : 'missed';

      let prevDate = addLocalDays(date, -1);
      while (prevDate >= plan.startDate && (pausedDates.has(prevDate) || isDatePaused(plan, prevDate))) {
        prevDate = addLocalDays(prevDate, -1);
      }
      const prevGoal = goalByDate[prevDate];
      const prevMet =
        prevDate >= plan.startDate &&
        prevGoal !== undefined &&
        (countMap.get(prevDate) || 0) >= prevGoal;
      const streakBreak = status === 'missed' && prevMet;
      const roundStart = roundStartDates.has(date);

      days.push({
        date,
        count,
        goal,
        ratio,
        level: computeHeatLevel(count, ratio),
        status,
        streakBreak,
        roundStart,
      });
    }
    gridWeeks.push({ weekStart, days });
  }

  return {
    active: Boolean(plan),
    plan,
    todayYmd,
    todayGoal,
    todayCount,
    todayRemaining,
    todayMet,
    todayPaused,
    activePause,
    resumeDate,
    pausedDates: Array.from(pausedDates),
    currentStreak,
    bestStreak,
    currentRound,
    nextGoalIfPerfect,
    demoteGoal,
    goalByDate,
    rounds,
    weeks: gridWeeks,
  };
}
