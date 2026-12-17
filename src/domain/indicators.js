import { EVENT_TYPES } from './constants.js';
import {
  addLocalDays,
  getDateRangeForPeriod,
  getEventLocalDate,
  getLocalDateString,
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
  EVENT_TYPES.ACTION_COMPLETED,
  EVENT_TYPES.ACTION_RESCHEDULED,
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
  if (stageText.includes('negocia') || stageText.includes('conversa') || stageText.includes('interess')) {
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
    items: [],
  };
}

/**
 * Agrupa o volume operacional de atividades executadas dia a dia (abordagens, follow-ups concluídos,
 * respostas, prévias, propostas, vendas e encerramentos) a partir dos eventos comprovados do CRM.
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

  const totals = makeEmptyDayActivity('total');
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

    if (!byDateMap.has(localDate)) {
      byDateMap.set(localDate, makeEmptyDayActivity(localDate));
    }
    const dayBucket = byDateMap.get(localDate);

    const applyEvent = (bucket) => {
      if (ev.type === EVENT_TYPES.FIRST_APPROACH) bucket.approaches += 1;
      else if (ev.type === EVENT_TYPES.ACTION_COMPLETED) bucket.followups += 1;
      else if (ev.type === EVENT_TYPES.STAGE_CHANGE) {
        const kind = classifyStageChangeEvent(ev);
        if (kind === 'followup') bucket.followups += 1;
        else if (kind === 'response') bucket.responses += 1;
      } else if (ev.type === EVENT_TYPES.RESPONSE || ev.type === EVENT_TYPES.INTEREST) {
        bucket.responses += 1;
      } else if (ev.type === EVENT_TYPES.PREVIEW_SENT) bucket.previews += 1;
      else if (ev.type === EVENT_TYPES.PROPOSAL_SENT) bucket.proposals += 1;
      else if (ev.type === EVENT_TYPES.SALE) bucket.sales += 1;
      else if (ev.type === EVENT_TYPES.CLOSED_LOST || ev.type === EVENT_TYPES.CLOSED_ENDED) {
        bucket.closures += 1;
      }
      bucket.totalActions += 1;
    };

    applyEvent(dayBucket);
    applyEvent(totals);
    dayBucket.items.push({ event: ev, contact });
  }

  const days = Array.from(byDateMap.values())
    .map((day) => ({
      ...day,
      items: day.items.sort((a, b) =>
        String(b.event.occurredAt || '').localeCompare(String(a.event.occurredAt || ''))
      ),
    }))
    .sort((a, b) => b.date.localeCompare(a.date));

  const activeDays = days.length;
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
