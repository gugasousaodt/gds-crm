import { EVENT_TYPES } from './constants.js';
import { getDateRangeForPeriod, getEventLocalDate, getLocalDateString } from './dates.js';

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
