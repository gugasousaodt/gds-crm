import {
  BACKUP_SCHEMA_VERSION,
  DEFAULT_STAGES,
  EVENT_TYPES,
  VALID_WALLETS,
  WALLETS,
} from './constants.js';
import { createContactRecord, createEventRecord } from './contacts.js';
import { isValidLocalDate } from './dates.js';
import { extractLegacyContactFields } from './formatters.js';
import { createTemplateRecord, validateTemplateInput } from './templates.js';
import {
  createExtractedCityRecord,
  validateExtractedCityInput,
} from './extractedCities.js';

export function createBackupPayload(
  { contacts, events, customStages, preferences, finance, messageTemplates, extractedCities },
  nowIso = new Date().toISOString()
) {
  return {
    app: 'gds-crm',
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: nowIso,
    contacts,
    events,
    customStages: {
      [WALLETS.TRIAGE]: Array.isArray(customStages?.[WALLETS.TRIAGE])
        ? customStages[WALLETS.TRIAGE]
        : [],
      [WALLETS.PROSPECTION]: Array.isArray(customStages?.[WALLETS.PROSPECTION])
        ? customStages[WALLETS.PROSPECTION]
        : [],
      [WALLETS.CLIENTS]: Array.isArray(customStages?.[WALLETS.CLIENTS])
        ? customStages[WALLETS.CLIENTS]
        : [],
      [WALLETS.CLOSED]: Array.isArray(customStages?.[WALLETS.CLOSED])
        ? customStages[WALLETS.CLOSED]
        : [],
    },
    preferences: preferences && typeof preferences === 'object' ? preferences : {},
    messageTemplates: Array.isArray(messageTemplates) ? messageTemplates : [],
    extractedCities: Array.isArray(extractedCities) ? extractedCities : [],
    ...(finance && typeof finance === 'object'
      ? {
          finance: {
            products: Array.isArray(finance.products) ? finance.products : [],
            productPrices: Array.isArray(finance.productPrices) ? finance.productPrices : [],
            monthlyGoals: Array.isArray(finance.monthlyGoals) ? finance.monthlyGoals : [],
            sales: Array.isArray(finance.sales) ? finance.sales : [],
            receivables: Array.isArray(finance.receivables) ? finance.receivables : [],
            expenses: Array.isArray(finance.expenses) ? finance.expenses : [],
            recurrences: Array.isArray(finance.recurrences) ? finance.recurrences : [],
          },
        }
      : {}),
  };
}

function normalizeWalletName(rawGroup) {
  const text = String(rawGroup || '').trim();
  if (!text) return WALLETS.PROSPECTION;
  const lower = text.toLowerCase();
  if (lower === 'triagem' || lower === 'base') return WALLETS.TRIAGE;
  if (lower === 'prospecção' || lower === 'prospeccao') return WALLETS.PROSPECTION;
  if (lower === 'clientes' || lower === 'cliente') return WALLETS.CLIENTS;
  if (lower === 'encerrados' || lower === 'encerrado') return WALLETS.CLOSED;
  return null;
}

function ensureCustomStageRecorded(customStages, group, stage) {
  if (!stage) return;
  const defaults = (DEFAULT_STAGES[group] || []).map((s) => s.toLowerCase());
  if (defaults.includes(stage.toLowerCase())) return;
  if (!customStages[group]) customStages[group] = [];
  const exists = customStages[group].some((s) => s.toLowerCase() === stage.toLowerCase());
  if (!exists) {
    customStages[group].push(stage);
  }
}

function parseLegacyV1(parsed, nowIso) {
  const errors = [];
  if (!Array.isArray(parsed.contacts)) {
    return { ok: false, errors: ['O campo "contacts" precisa ser uma lista.'] };
  }

  const seenIds = new Set();
  const contacts = [];
  const events = [];
  const customStages = {
    [WALLETS.PROSPECTION]: [],
    [WALLETS.CLIENTS]: [],
    [WALLETS.CLOSED]: [],
  };

  parsed.contacts.forEach((raw, idx) => {
    const rowLabel = `Contato #${idx + 1}`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${rowLabel}: formato inválido.`);
      return;
    }

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) {
      errors.push(`${rowLabel}: identificador "id" ausente ou inválido.`);
      return;
    }
    if (seenIds.has(id)) {
      errors.push(`${rowLabel}: identificador duplicado "${id}".`);
      return;
    }
    seenIds.add(id);

    const group = normalizeWalletName(raw.group);
    if (!group) {
      errors.push(`${rowLabel} (${id}): carteira "${raw.group}" não reconhecida.`);
      return;
    }

    const due = typeof raw.due === 'string' ? raw.due.trim() : '';
    if (due && !isValidLocalDate(due)) {
      errors.push(`${rowLabel} (${id}): data "due" inválida ("${due}"). Use AAAA-MM-DD.`);
      return;
    }

    if (raw.history !== undefined && !Array.isArray(raw.history)) {
      errors.push(`${rowLabel} (${id}): o campo "history" deve ser uma lista de textos.`);
      return;
    }

    const stage =
      typeof raw.stage === 'string' && raw.stage.trim()
        ? raw.stage.trim()
        : DEFAULT_STAGES[group][0];

    ensureCustomStageRecorded(customStages, group, stage);

    const extracted = extractLegacyContactFields(raw.contact);
    const contact = createContactRecord(
      {
        id,
        version: 1,
        businessName: typeof raw.name === 'string' ? raw.name.trim() : '',
        niche: typeof raw.niche === 'string' ? raw.niche.trim() : '',
        group,
        stage,
        instagram: extracted.instagram,
        whatsapp: extracted.whatsapp,
        email: extracted.email,
        legacyContactRaw: extracted.legacyContactRaw,
        nextAction: typeof raw.action === 'string' ? raw.action.trim() : '',
        nextActionDue: due,
        closureType:
          group === WALLETS.CLOSED
            ? stage.toLowerCase().includes('relacionamento')
              ? 'completed_ended'
              : 'lost'
            : '',
      },
      nowIso
    );

    contacts.push(contact);

    const historyLines = Array.isArray(raw.history) ? raw.history : [];
    historyLines.forEach((line, lineIndex) => {
      if (typeof line !== 'string') return;
      const text = line.trim();
      if (!text) return;
      events.push(
        createEventRecord({
          id: `legacy_${id}_${lineIndex + 1}`,
          contactId: id,
          type: EVENT_TYPES.LEGACY_NOTE,
          occurredAt: null,
          dateProven: false,
          summary: text,
          details: '',
          meta: {
            legacyRaw: text,
            legacyOrder: lineIndex,
          },
        })
      );
    });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const customStagesCount = Object.values(customStages).reduce((sum, arr) => sum + arr.length, 0);

  return {
    ok: true,
    formatVersion: 1,
    summary: {
      contactsCount: contacts.length,
      eventsCount: events.length,
      customStagesCount,
      legacyHistoryLinesCount: events.length,
    },
    data: {
      contacts,
      events,
      customStages,
      preferences: {},
    },
  };
}

function parseCurrentV2(parsed, nowIso) {
  const errors = [];

  if (!Array.isArray(parsed.contacts)) {
    errors.push('O campo "contacts" precisa ser uma lista.');
  }
  if (!Array.isArray(parsed.events)) {
    errors.push('O campo "events" precisa ser uma lista.');
  }
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const seenContactIds = new Set();
  const contacts = [];
  const customStages = {
    [WALLETS.PROSPECTION]: [],
    [WALLETS.CLIENTS]: [],
    [WALLETS.CLOSED]: [],
  };

  if (parsed.customStages && typeof parsed.customStages === 'object') {
    for (const wallet of VALID_WALLETS) {
      const list = parsed.customStages[wallet];
      if (Array.isArray(list)) {
        list.forEach((stageName) => {
          if (typeof stageName === 'string' && stageName.trim()) {
            ensureCustomStageRecorded(customStages, wallet, stageName.trim());
          }
        });
      }
    }
  }

  parsed.contacts.forEach((raw, idx) => {
    const label = `Contato #${idx + 1}`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${label}: formato inválido.`);
      return;
    }

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) {
      errors.push(`${label}: identificador "id" ausente.`);
      return;
    }
    if (seenContactIds.has(id)) {
      errors.push(`${label}: identificador duplicado "${id}".`);
      return;
    }
    seenContactIds.add(id);

    const group = normalizeWalletName(raw.group);
    if (!group) {
      errors.push(`${label} (${id}): carteira "${raw.group}" inválida.`);
      return;
    }

    const due = typeof raw.nextActionDue === 'string' ? raw.nextActionDue.trim() : '';
    if (due && !isValidLocalDate(due)) {
      errors.push(`${label} (${id}): data "nextActionDue" inválida ("${due}").`);
      return;
    }

    const contact = createContactRecord({ ...raw, id, group, nextActionDue: due }, nowIso);
    ensureCustomStageRecorded(customStages, group, contact.stage);
    contacts.push(contact);
  });

  const validEventTypes = new Set(Object.values(EVENT_TYPES));
  const seenEventIds = new Set();
  const events = [];

  parsed.events.forEach((raw, idx) => {
    const label = `Evento #${idx + 1}`;
    if (!raw || typeof raw !== 'object') {
      errors.push(`${label}: formato inválido.`);
      return;
    }

    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) {
      errors.push(`${label}: identificador "id" ausente.`);
      return;
    }
    if (seenEventIds.has(id)) {
      errors.push(`${label}: identificador duplicado "${id}".`);
      return;
    }
    seenEventIds.add(id);

    const contactId = typeof raw.contactId === 'string' ? raw.contactId.trim() : '';
    if (!contactId || !seenContactIds.has(contactId)) {
      errors.push(`${label} (${id}): referência "contactId" inexistente ("${contactId}").`);
      return;
    }

    if (!validEventTypes.has(raw.type)) {
      errors.push(`${label} (${id}): tipo de evento desconhecido ("${raw.type}").`);
      return;
    }

    const dateProven = raw.dateProven !== false && Boolean(raw.occurredAt);
    if (dateProven && Number.isNaN(new Date(raw.occurredAt).getTime())) {
      errors.push(`${label} (${id}): data do evento inválida ("${raw.occurredAt}").`);
      return;
    }

    events.push(
      createEventRecord({
        id,
        contactId,
        type: raw.type,
        occurredAt: dateProven ? raw.occurredAt : null,
        dateProven,
        summary: raw.summary || '',
        details: raw.details || '',
        meta: raw.meta || {},
      })
    );
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const customStagesCount = Object.values(customStages).reduce((sum, arr) => sum + arr.length, 0);
  const legacyHistoryLinesCount = events.filter((e) => !e.dateProven).length;

  const financeData =
    parsed.finance && typeof parsed.finance === 'object'
      ? {
          products: Array.isArray(parsed.finance.products) ? parsed.finance.products : [],
          productPrices: Array.isArray(parsed.finance.productPrices)
            ? parsed.finance.productPrices
            : [],
          monthlyGoals: Array.isArray(parsed.finance.monthlyGoals)
            ? parsed.finance.monthlyGoals
            : [],
          sales: Array.isArray(parsed.finance.sales) ? parsed.finance.sales : [],
          receivables: Array.isArray(parsed.finance.receivables) ? parsed.finance.receivables : [],
          expenses: Array.isArray(parsed.finance.expenses) ? parsed.finance.expenses : [],
          recurrences: Array.isArray(parsed.finance.recurrences) ? parsed.finance.recurrences : [],
        }
      : undefined;

  const messageTemplates = Array.isArray(parsed.messageTemplates)
    ? parsed.messageTemplates
        .filter((item) => item && typeof item === 'object' && validateTemplateInput(item).valid)
        .map((item) => createTemplateRecord(item, nowIso))
    : undefined;

  const extractedCities = Array.isArray(parsed.extractedCities)
    ? parsed.extractedCities
        .filter(
          (item) => item && typeof item === 'object' && validateExtractedCityInput(item).valid
        )
        .map((item) => createExtractedCityRecord(item, nowIso))
    : undefined;

  return {
    ok: true,
    formatVersion: 2,
    summary: {
      contactsCount: contacts.length,
      eventsCount: events.length,
      customStagesCount,
      legacyHistoryLinesCount,
      salesCount: financeData?.sales?.length || 0,
      templatesCount: messageTemplates ? messageTemplates.length : 0,
      extractedCitiesCount: extractedCities ? extractedCities.length : 0,
    },
    data: {
      contacts,
      events,
      customStages,
      preferences:
        parsed.preferences && typeof parsed.preferences === 'object' ? parsed.preferences : {},
      ...(messageTemplates !== undefined ? { messageTemplates } : {}),
      ...(extractedCities !== undefined ? { extractedCities } : {}),
      ...(financeData ? { finance: financeData } : {}),
    },
  };
}

/**
 * Valida o JSON de backup integralmente antes de qualquer gravação.
 * Aceita versão 2 (atual) e versão 1 (GDS CRM legado).
 */
export function validateAndParseBackup(rawText, nowIso = new Date().toISOString()) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, errors: ['O arquivo está vazio.'] };
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, errors: ['Arquivo JSON inválido. Verifique a integridade do arquivo.'] };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, errors: ['A raiz do backup precisa ser um objeto JSON válido.'] };
  }

  if (parsed.version === 1) {
    return parseLegacyV1(parsed, nowIso);
  }

  if (parsed.version === 2) {
    return parseCurrentV2(parsed, nowIso);
  }

  return {
    ok: false,
    errors: [
      `Versão de backup não suportada (${String(parsed.version)}). São aceitas as versões 1 (legado) e 2.`,
    ],
  };
}
