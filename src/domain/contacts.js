import {
  CLOSURE_TYPES,
  DEFAULT_STAGES,
  EVENT_LABELS,
  EVENT_TYPES,
  STAGE_TO_MILESTONE_EVENT,
  WALLETS,
} from './constants.js';
import {
  addLocalDays,
  getEventLocalDate,
  getLocalDateString,
  isValidLocalDate,
} from './dates.js';
import { getContactDisplayName } from './formatters.js';

export function generateId(prefix = '') {
  const core =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return prefix ? `${prefix}_${core}` : core;
}

export function createEmptyQualification() {
  return {
    businessSummary: '',
    targetAudience: '',
    observedProblem: '',
    pageGoal: '',
    expectedVisitorAction: '',
    visualDirection: '',
    verifiableProofs: '',
    materialLinks: '',
  };
}

export function normalizeQualification(input = {}) {
  const base = createEmptyQualification();
  if (!input || typeof input !== 'object') return base;
  for (const key of Object.keys(base)) {
    base[key] = typeof input[key] === 'string' ? input[key] : '';
  }
  return base;
}

export function validateQuickLead(input) {
  const errors = {};
  const businessName = (input.businessName || '').trim();
  const contactName = (input.contactName || '').trim();

  if (!businessName && !contactName) {
    errors.businessName = 'Informe o nome do negócio ou da pessoa.';
  }

  const due = (input.nextActionDue || '').trim();
  if (due && !isValidLocalDate(due)) {
    errors.nextActionDue = 'Informe uma data válida no formato AAAA-MM-DD.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateContactData(contact) {
  const errors = {};
  const businessName = (contact.businessName || '').trim();
  const contactName = (contact.contactName || '').trim();

  if (!businessName && !contactName) {
    errors.businessName = 'Informe ao menos o nome do negócio ou da pessoa de contato.';
  }

  const due = (contact.nextActionDue || '').trim();
  if (due && !isValidLocalDate(due)) {
    errors.nextActionDue = 'Data da próxima ação inválida.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function createContactRecord(input, nowIso = new Date().toISOString()) {
  const group = input.group || WALLETS.PROSPECTION;
  const defaultStage = (DEFAULT_STAGES[group] || DEFAULT_STAGES[WALLETS.PROSPECTION])[0];

  return {
    id: input.id || generateId('ct'),
    version: typeof input.version === 'number' && input.version >= 1 ? input.version : 1,
    businessName: (input.businessName || '').trim(),
    contactName: (input.contactName || '').trim(),
    niche: (input.niche || '').trim(),
    group,
    stage: (input.stage || defaultStage).trim(),
    instagram: (input.instagram || '').trim(),
    whatsapp: (input.whatsapp || '').trim(),
    email: (input.email || '').trim(),
    website: (input.website || '').trim(),
    legacyContactRaw: (input.legacyContactRaw || '').trim(),
    nextAction: (input.nextAction || '').trim(),
    nextActionDue: (input.nextActionDue || '').trim(),
    solutionInterest: (input.solutionInterest || '').trim(),
    leadOrigin: (input.leadOrigin || '').trim(),
    approachChannel: (input.approachChannel || '').trim(),
    previewUrl: (input.previewUrl || '').trim(),
    proposalUrl: (input.proposalUrl || '').trim(),
    negotiatedValue:
      typeof input.negotiatedValue === 'number' && Number.isFinite(input.negotiatedValue)
        ? input.negotiatedValue
        : null,
    contractedService: (input.contractedService || '').trim(),
    contractedValue:
      typeof input.contractedValue === 'number' && Number.isFinite(input.contractedValue)
        ? input.contractedValue
        : null,
    receivedValue:
      typeof input.receivedValue === 'number' && Number.isFinite(input.receivedValue)
        ? input.receivedValue
        : null,
    closedWonAt: input.closedWonAt || null,
    closureType: input.closureType || '',
    closureReason: (input.closureReason || '').trim(),
    closureNote: (input.closureNote || '').trim(),
    doNotContact: Boolean(input.doNotContact),
    qualification: normalizeQualification(input.qualification),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function createEventRecord({
  id,
  contactId,
  type,
  occurredAt = new Date().toISOString(),
  dateProven = true,
  summary = '',
  details = '',
  meta = {},
}) {
  return {
    id: id || generateId('ev'),
    contactId,
    type,
    occurredAt: dateProven ? occurredAt : null,
    dateProven: Boolean(dateProven),
    summary: (summary || EVENT_LABELS[type] || 'Atualização').trim(),
    details: (details || '').trim(),
    meta: meta && typeof meta === 'object' ? { ...meta } : {},
  };
}

/**
 * Monta mudança de etapa; quando a etapa representa marco comercial, gera um único registro que alimenta histórico e indicadores.
 */
export function buildStageTransition(
  contact,
  newStage,
  nowIso = new Date().toISOString(),
  existingEvents = []
) {
  const targetStage = (newStage || '').trim();
  if (!targetStage || targetStage === contact.stage) {
    return null;
  }

  const milestoneType =
    contact.group === WALLETS.PROSPECTION ? STAGE_TO_MILESTONE_EVENT[targetStage] : null;
  const hasMilestoneAlready = Boolean(
    milestoneType &&
      Array.isArray(existingEvents) &&
      existingEvents.some(
        (ev) => ev && ev.type === milestoneType && (!ev.contactId || ev.contactId === contact.id)
      )
  );

  const updatedContact = {
    ...contact,
    stage: targetStage,
    updatedAt: nowIso,
  };

  // Se o contato já possui esse marco registrado, trata a troca de etapa como ajuste sem duplicar evento
  if (hasMilestoneAlready) {
    return { updatedContact, event: null };
  }

  const eventType = milestoneType || EVENT_TYPES.STAGE_CHANGE;

  const summary = milestoneType
    ? `${EVENT_LABELS[milestoneType]} (etapa alterada para ${targetStage})`
    : `Etapa alterada de ${contact.stage} para ${targetStage}`;

  const event = createEventRecord({
    contactId: contact.id,
    type: eventType,
    occurredAt: nowIso,
    dateProven: true,
    summary,
    meta: {
      fromGroup: contact.group,
      toGroup: contact.group,
      fromStage: contact.stage,
      toStage: targetStage,
      viaStageChange: true,
    },
  });

  return { updatedContact, event };
}

export function buildCompleteAction(
  contact,
  { completionNote = '', nextAction = '', nextActionDue = '', leadResponded = false },
  nowIso = new Date().toISOString()
) {
  const cleanedDue = (nextActionDue || '').trim();
  if (cleanedDue && !isValidLocalDate(cleanedDue)) {
    throw new Error('Data da próxima ação inválida.');
  }

  const completedText = contact.nextAction || 'Retorno agendado';
  const updatedContact = {
    ...contact,
    nextAction: (nextAction || '').trim(),
    nextActionDue: cleanedDue,
    updatedAt: nowIso,
  };

  const summary = `Ação concluída: ${completedText}`;
  const event = createEventRecord({
    contactId: contact.id,
    type: EVENT_TYPES.ACTION_COMPLETED,
    occurredAt: nowIso,
    dateProven: true,
    summary,
    details: completionNote,
    meta: {
      completedAction: completedText,
      previousDue: contact.nextActionDue || '',
      nextAction: updatedContact.nextAction,
      nextActionDue: updatedContact.nextActionDue,
    },
  });

  const events = [event];
  if (leadResponded) {
    events.push(
      createEventRecord({
        contactId: contact.id,
        type: EVENT_TYPES.RESPONSE,
        occurredAt: nowIso,
        dateProven: true,
        summary: 'Resposta recebida',
        details: completionNote,
        meta: {
          viaActionCompleted: true,
          completedAction: completedText,
        },
      })
    );
  }

  return { updatedContact, event, events };
}

export function buildRescheduleAction(
  contact,
  { newDue, nextAction, reason = '' },
  nowIso = new Date().toISOString()
) {
  const cleanedDue = (newDue || '').trim();
  if (!isValidLocalDate(cleanedDue)) {
    throw new Error('Selecione uma data válida para reagendar.');
  }

  const finalAction =
    typeof nextAction === 'string' && nextAction.trim()
      ? nextAction.trim()
      : contact.nextAction;

  const updatedContact = {
    ...contact,
    nextAction: finalAction,
    nextActionDue: cleanedDue,
    updatedAt: nowIso,
  };

  const event = createEventRecord({
    contactId: contact.id,
    type: EVENT_TYPES.ACTION_RESCHEDULED,
    occurredAt: nowIso,
    dateProven: true,
    summary: `Retorno reagendado para ${cleanedDue.split('-').reverse().join('/')}`,
    details: reason,
    meta: {
      previousDue: contact.nextActionDue || '',
      newDue: cleanedDue,
      actionText: finalAction,
    },
  });

  return { updatedContact, event };
}

/**
 * Converte a mesma ficha para Clientes, protegendo contra fechamento duplicado.
 */
export function buildCloseSale(contact, payload, nowIso = new Date().toISOString()) {
  if (contact.group === WALLETS.CLIENTS && contact.closedWonAt) {
    const err = new Error('Este contato já possui fechamento registrado em Clientes.');
    err.code = 'DUPLICATE_SALE';
    throw err;
  }

  const clientStage = (payload.clientStage || DEFAULT_STAGES[WALLETS.CLIENTS][0]).trim();
  const contractedService = (
    payload.contractedService ||
    contact.solutionInterest ||
    ''
  ).trim();

  const contractedValue =
    typeof payload.contractedValue === 'number' && Number.isFinite(payload.contractedValue)
      ? payload.contractedValue
      : null;

  const receivedValue =
    typeof payload.receivedValue === 'number' && Number.isFinite(payload.receivedValue)
      ? payload.receivedValue
      : null;

  let closedOccurredAt = nowIso;
  if (payload.closedDate && isValidLocalDate(payload.closedDate)) {
    const todayLocal = getLocalDateString(new Date(nowIso));
    if (payload.closedDate !== todayLocal) {
      const [y, m, d] = payload.closedDate.split('-').map(Number);
      closedOccurredAt = new Date(y, m - 1, d, 12, 0, 0).toISOString();
    }
  }

  const replaceFollowUp = Boolean(payload.replaceFollowUp);
  const newNextAction = replaceFollowUp
    ? (payload.firstProjectAction || '').trim()
    : contact.nextAction;
  const newNextActionDue = replaceFollowUp
    ? (payload.firstProjectActionDue || '').trim()
    : contact.nextActionDue;

  if (newNextActionDue && !isValidLocalDate(newNextActionDue)) {
    throw new Error('Data da primeira ação do projeto inválida.');
  }

  const updatedContact = {
    ...contact,
    group: WALLETS.CLIENTS,
    stage: clientStage,
    contractedService,
    contractedValue,
    receivedValue,
    closedWonAt: closedOccurredAt,
    closureType: '',
    closureReason: '',
    closureNote: '',
    nextAction: newNextAction,
    nextActionDue: newNextActionDue,
    updatedAt: nowIso,
  };

  const event = createEventRecord({
    contactId: contact.id,
    type: EVENT_TYPES.SALE,
    occurredAt: closedOccurredAt,
    dateProven: true,
    summary: contractedService
      ? `Fechamento registrado: ${contractedService}`
      : 'Fechamento registrado (movido para Clientes)',
    details: (payload.note || '').trim(),
    meta: {
      fromGroup: contact.group,
      toGroup: WALLETS.CLIENTS,
      fromStage: contact.stage,
      toStage: clientStage,
      contractedService,
      contractedValue,
      receivedValue,
    },
  });

  return { updatedContact, event };
}

/**
 * Encerra o contato e remove retornos operacionais da agenda.
 */
export function buildCloseContact(contact, payload, nowIso = new Date().toISOString()) {
  const closureType =
    payload.closureType === CLOSURE_TYPES.COMPLETED_ENDED
      ? CLOSURE_TYPES.COMPLETED_ENDED
      : CLOSURE_TYPES.LOST;

  const targetStage =
    closureType === CLOSURE_TYPES.COMPLETED_ENDED
      ? 'Relacionamento encerrado'
      : 'Negociação perdida';

  const closureReason = (payload.closureReason || '').trim();
  const closureNote = (payload.closureNote || '').trim();
  const doNotContact = Boolean(payload.doNotContact);
  const leadResponded = Boolean(payload.leadResponded);

  const updatedContact = {
    ...contact,
    group: WALLETS.CLOSED,
    stage: targetStage,
    closureType,
    closureReason,
    closureNote,
    doNotContact,
    nextAction: '',
    nextActionDue: '',
    updatedAt: nowIso,
  };

  const eventType =
    closureType === CLOSURE_TYPES.COMPLETED_ENDED
      ? EVENT_TYPES.CLOSED_ENDED
      : EVENT_TYPES.CLOSED_LOST;

  const summary = closureReason
    ? `${targetStage}: ${closureReason}`
    : targetStage;

  const event = createEventRecord({
    contactId: contact.id,
    type: eventType,
    occurredAt: nowIso,
    dateProven: true,
    summary,
    details: closureNote,
    meta: {
      fromGroup: contact.group,
      toGroup: WALLETS.CLOSED,
      fromStage: contact.stage,
      toStage: targetStage,
      closureType,
      closureReason,
      doNotContact,
      clearedDue: contact.nextActionDue || '',
      clearedAction: contact.nextAction || '',
    },
  });

  const events = leadResponded
    ? [
        createEventRecord({
          contactId: contact.id,
          type: EVENT_TYPES.RESPONSE,
          occurredAt: nowIso,
          dateProven: true,
          summary: 'Resposta recebida',
          details: closureNote || closureReason,
          meta: {
            viaCloseContact: true,
            closureReason,
          },
        }),
        event,
      ]
    : [event];

  return { updatedContact, event, events };
}

export function buildReactivateContact(contact, targetGroup = WALLETS.PROSPECTION, nowIso = new Date().toISOString()) {
  const group = targetGroup === WALLETS.CLIENTS ? WALLETS.CLIENTS : WALLETS.PROSPECTION;
  const stage = DEFAULT_STAGES[group][0];

  const updatedContact = {
    ...contact,
    group,
    stage,
    closureType: '',
    closureReason: '',
    closureNote: '',
    updatedAt: nowIso,
  };

  const event = createEventRecord({
    contactId: contact.id,
    type: EVENT_TYPES.STAGE_CHANGE,
    occurredAt: nowIso,
    dateProven: true,
    summary: `Contato reativado em ${group} (${stage})`,
    meta: {
      fromGroup: contact.group,
      toGroup: group,
      fromStage: contact.stage,
      toStage: stage,
    },
  });

  return { updatedContact, event };
}

function normalizeStageMatchKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_\s]+/g, ' ')
    .toLowerCase()
    .trim();
}

function resolveMatchingStageName(targetName, availableStages = []) {
  const targetKey = normalizeStageMatchKey(targetName);
  if (!targetKey || !Array.isArray(availableStages)) return targetName;
  const match = availableStages.find((stage) => normalizeStageMatchKey(stage) === targetKey);
  return match || targetName;
}

export function buildManualEvent(
  contact,
  { type, details = '', occurredAt, syncStage = false, availableStages = [] },
  nowIso = new Date().toISOString()
) {
  const finalOccurredAt = occurredAt || nowIso;
  let updatedContact = {
    ...contact,
    updatedAt: nowIso,
  };

  let stageTarget = null;
  if (syncStage && contact.group === WALLETS.PROSPECTION) {
    const reverseMap = {
      [EVENT_TYPES.FIRST_APPROACH]: 'Abordado',
      [EVENT_TYPES.FOLLOWUP_1]: 'Follow Up 1',
      [EVENT_TYPES.FOLLOWUP_2]: 'Follow Up 2',
      [EVENT_TYPES.BREAK_UP]: 'Break Up',
      [EVENT_TYPES.RESPONSE]: 'Em conversa',
      [EVENT_TYPES.PREVIEW_SENT]: 'Prévia enviada',
      [EVENT_TYPES.PROPOSAL_SENT]: 'Proposta enviada',
    };
    const mapped = reverseMap[type];
    const resolvedStage = mapped ? resolveMatchingStageName(mapped, availableStages) : null;
    if (resolvedStage && resolvedStage !== contact.stage) {
      stageTarget = resolvedStage;
      updatedContact = {
        ...updatedContact,
        stage: resolvedStage,
      };
    }
  }

  const label = EVENT_LABELS[type] || 'Nota';
  const summary =
    type === EVENT_TYPES.NOTE
      ? (details || '').trim().slice(0, 120) || 'Nota registrada'
      : stageTarget
        ? `${label} (etapa atualizada para ${stageTarget})`
        : label;

  const event = createEventRecord({
    contactId: contact.id,
    type,
    occurredAt: finalOccurredAt,
    dateProven: true,
    summary,
    details: type === EVENT_TYPES.NOTE ? details : details,
    meta: stageTarget
      ? {
          fromGroup: contact.group,
          toGroup: contact.group,
          fromStage: contact.stage,
          toStage: stageTarget,
        }
      : {},
  });

  return { updatedContact, event };
}

/**
 * Calcula filas da tela Hoje usando data local.
 */
export function getTodayQueues(contacts, todayYmd = getLocalDateString()) {
  const overdue = [];
  const dueToday = [];
  const unplanned = [];

  for (const contact of contacts) {
    if (contact.group === WALLETS.CLOSED || contact.group === WALLETS.TRIAGE) continue;
    if (contact.doNotContact) continue;

    const due = (contact.nextActionDue || '').trim();
    if (!due || !isValidLocalDate(due)) {
      unplanned.push({
        ...contact,
        hasActionWithoutDate: Boolean((contact.nextAction || '').trim()),
      });
      continue;
    }

    if (due < todayYmd) {
      overdue.push(contact);
    } else if (due === todayYmd) {
      dueToday.push(contact);
    }
  }

  // Atrasados: mais antigos primeiro
  overdue.sort((a, b) => {
    if (a.nextActionDue !== b.nextActionDue) {
      return a.nextActionDue.localeCompare(b.nextActionDue);
    }
    return getContactDisplayName(a).localeCompare(getContactDisplayName(b), 'pt-BR');
  });

  dueToday.sort((a, b) =>
    getContactDisplayName(a).localeCompare(getContactDisplayName(b), 'pt-BR')
  );

  // Ações com texto mas sem prazo aparecem primeiro para planejamento
  unplanned.sort((a, b) => {
    if (a.hasActionWithoutDate !== b.hasActionWithoutDate) {
      return a.hasActionWithoutDate ? -1 : 1;
    }
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  return { overdue, dueToday, unplanned };
}

export const FOLLOWUP_STRATEGY_OPTIONS = [
  { id: 'all', label: 'Todos' },
  { id: 'followup_1', label: 'Follow-up 1' },
  { id: 'followup_2', label: 'Follow-up 2' },
  { id: 'break_up', label: 'Break-up' },
  { id: 'other', label: 'Outros' },
];

const FOLLOWUP_1_REGEX = /\b(follow\s*up\s*1|followup\s*1|fu\s*1|fup\s*1|1\s*follow|primeiro\s*follow)\b/;
const FOLLOWUP_2_REGEX = /\b(follow\s*up\s*2|followup\s*2|fu\s*2|fup\s*2|2\s*follow|segundo\s*follow)\b/;
const BREAK_UP_REGEX = /\b(break\s*up|breakup|despedida|ultimo\s*contato|ultimo\s*retorno|ultima\s*tentativa)\b/;

/**
 * Classifica a estratégia de follow-up com base na próxima ação do lead
 * (não pela etapa, pois quem está em Abordado tem próxima ação Follow Up 1, etc.).
 */
export function classifyFollowupStrategy(contact) {
  const normalized = String(contact?.nextAction || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-_.,;:!?/()]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();

  if (!normalized) return 'other';
  if (FOLLOWUP_1_REGEX.test(normalized)) return 'followup_1';
  if (FOLLOWUP_2_REGEX.test(normalized)) return 'followup_2';
  if (BREAK_UP_REGEX.test(normalized)) return 'break_up';
  return 'other';
}

export function filterTodayQueueByStrategy(list = [], strategy = 'all') {
  if (!strategy || strategy === 'all') return list;
  return list.filter((contact) => classifyFollowupStrategy(contact) === strategy);
}

export function getAvailableStagesForGroup(group, customStages = {}, contacts = []) {
  const seen = new Set();
  const ordered = [];

  const add = (value) => {
    const clean = (value || '').trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    ordered.push(clean);
  };

  for (const s of DEFAULT_STAGES[group] || []) add(s);
  for (const s of customStages[group] || []) add(s);
  for (const c of contacts) {
    if (c.group === group && c.stage) add(c.stage);
  }

  return ordered;
}

function getActivityRange(dateFilter, customDate, todayYmd) {
  if (dateFilter === 'activity_today') {
    return { start: todayYmd, end: todayYmd };
  }
  if (dateFilter === 'activity_yesterday') {
    const yesterday = addLocalDays(todayYmd, -1);
    return { start: yesterday, end: yesterday };
  }
  if (dateFilter === 'activity_7d') {
    return { start: addLocalDays(todayYmd, -6), end: todayYmd };
  }
  if (dateFilter === 'activity_30d') {
    return { start: addLocalDays(todayYmd, -29), end: todayYmd };
  }
  if (dateFilter === 'activity_custom' && isValidLocalDate(customDate)) {
    return { start: customDate, end: customDate };
  }
  return null;
}

function isLocalDateInRange(ymd, range) {
  if (!ymd || !range) return false;
  return ymd >= range.start && ymd <= range.end;
}

function eventMatchesStage(event, stage) {
  if (!event || !stage) return false;
  if (event.meta?.toStage === stage) return true;
  const milestoneType = STAGE_TO_MILESTONE_EVENT[stage];
  if (milestoneType && event.type === milestoneType) return true;
  return false;
}

function getMatchingActivityTimestamp(contact, contactEvents, { group, stage, closureType, range }) {
  const provenEvents = contactEvents.filter((ev) => ev.dateProven !== false && ev.occurredAt);
  let latestIso = '';

  const consider = (iso) => {
    const localDay = getEventLocalDate(iso);
    if (isLocalDateInRange(localDay, range) && iso > latestIso) {
      latestIso = iso;
    }
  };

  if (stage) {
    const stageEvents = provenEvents.filter((ev) => eventMatchesStage(ev, stage));
    for (const ev of stageEvents) {
      consider(ev.occurredAt);
    }
    if (!latestIso && stageEvents.length === 0 && contact.createdAt) {
      consider(contact.createdAt);
    }
    return latestIso;
  }

  if (group === WALLETS.CLOSED && closureType) {
    const targetEventType =
      closureType === CLOSURE_TYPES.LOST ? EVENT_TYPES.CLOSED_LOST : EVENT_TYPES.CLOSED_ENDED;
    const closureEvents = provenEvents.filter((ev) => ev.type === targetEventType);
    for (const ev of closureEvents) {
      consider(ev.occurredAt);
    }
    if (!latestIso && closureEvents.length === 0 && contact.updatedAt) {
      consider(contact.updatedAt);
    }
    return latestIso;
  }

  for (const ev of provenEvents) {
    consider(ev.occurredAt);
  }
  if (contact.createdAt) {
    consider(contact.createdAt);
  }
  if (!latestIso && group === WALLETS.CLOSED && contact.updatedAt) {
    consider(contact.updatedAt);
  }

  return latestIso;
}

export function filterWalletContacts(
  contacts,
  {
    group,
    search = '',
    stage = '',
    niche = '',
    channel = '',
    closureType = '',
    scheduleFilter = '',
    dateFilter = '',
    customDate = '',
    events = [],
    todayYmd = getLocalDateString(),
  }
) {
  const q = search.trim().toLowerCase();
  const effectiveDateFilter = dateFilter || scheduleFilter;
  const activityRange = getActivityRange(effectiveDateFilter, customDate, todayYmd);

  let eventsByContact = null;
  if (activityRange) {
    eventsByContact = new Map();
    for (const ev of events) {
      if (!ev?.contactId) continue;
      const list = eventsByContact.get(ev.contactId);
      if (list) list.push(ev);
      else eventsByContact.set(ev.contactId, [ev]);
    }
  }

  const matchedActivityAt = new Map();
  const tomorrowYmd = addLocalDays(todayYmd, 1);
  const next7EndYmd = addLocalDays(todayYmd, 6);

  return contacts
    .filter((c) => {
      if (group && c.group !== group) return false;
      if (stage && c.stage !== stage) return false;
      if (niche && (c.niche || '') !== niche) return false;
      if (channel && (c.approachChannel || '') !== channel) return false;
      if (closureType && (c.closureType || '') !== closureType) return false;

      const due = (c.nextActionDue || '').trim();
      const hasValidDue = Boolean(due && isValidLocalDate(due));

      if (effectiveDateFilter === 'no_date' || effectiveDateFilter === 'due_none') {
        if (hasValidDue) return false;
      } else if (effectiveDateFilter === 'action_no_date') {
        if (!(c.nextAction || '').trim() || hasValidDue) return false;
      } else if (effectiveDateFilter === 'due_overdue') {
        if (!hasValidDue || due >= todayYmd) return false;
      } else if (effectiveDateFilter === 'due_today') {
        if (!hasValidDue || due !== todayYmd) return false;
      } else if (effectiveDateFilter === 'due_tomorrow') {
        if (!hasValidDue || due !== tomorrowYmd) return false;
      } else if (effectiveDateFilter === 'due_7d') {
        if (!hasValidDue || due < todayYmd || due > next7EndYmd) return false;
      } else if (activityRange) {
        const contactEvents = eventsByContact.get(c.id) || [];
        const matchedIso = getMatchingActivityTimestamp(c, contactEvents, {
          group,
          stage,
          closureType,
          range: activityRange,
        });
        if (!matchedIso) return false;
        matchedActivityAt.set(c.id, matchedIso);
      }

      if (q) {
        const haystack = [
          c.businessName,
          c.contactName,
          c.instagram,
          c.whatsapp,
          c.legacyContactRaw,
          c.niche,
          c.contractedService,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    })
    .sort((a, b) => {
      if (activityRange) {
        const actA = matchedActivityAt.get(a.id) || '';
        const actB = matchedActivityAt.get(b.id) || '';
        if (actA !== actB) return actB.localeCompare(actA);
        return getContactDisplayName(a).localeCompare(getContactDisplayName(b), 'pt-BR');
      }

      // Ativos com prazo mais próximo primeiro, depois mais recentemente atualizados
      if (group !== WALLETS.CLOSED) {
        const dueA = a.nextActionDue || '9999-12-31';
        const dueB = b.nextActionDue || '9999-12-31';
        if (dueA !== dueB) return dueA.localeCompare(dueB);
      }
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
}
