import { generateId } from './contacts.js';
import { getLocalDateString } from './dates.js';

export const EXTRACTED_CITY_STATUS = {
  PLANNED: 'planned',
  IN_PROGRESS: 'in_progress',
  EXTRACTED: 'extracted',
};

export const EXTRACTED_CITY_STATUS_LABELS = {
  [EXTRACTED_CITY_STATUS.PLANNED]: 'Planejada',
  [EXTRACTED_CITY_STATUS.IN_PROGRESS]: 'Em andamento',
  [EXTRACTED_CITY_STATUS.EXTRACTED]: 'Extraída',
};

export const BRAZILIAN_STATES = [
  'AC',
  'AL',
  'AP',
  'AM',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MT',
  'MS',
  'MG',
  'PA',
  'PB',
  'PR',
  'PE',
  'PI',
  'RJ',
  'RN',
  'RS',
  'RO',
  'RR',
  'SC',
  'SP',
  'SE',
  'TO',
];

const VALID_STATUS_SET = new Set(Object.values(EXTRACTED_CITY_STATUS));
const VALID_UF_SET = new Set(BRAZILIAN_STATES);

const STATUS_PRIORITY = {
  [EXTRACTED_CITY_STATUS.EXTRACTED]: 3,
  [EXTRACTED_CITY_STATUS.IN_PROGRESS]: 2,
  [EXTRACTED_CITY_STATUS.PLANNED]: 1,
};

export function normalizeLocationKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeStateUf(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 2);
}

export function getExtractedCityKey(niche, city, state = '') {
  return `${normalizeLocationKey(niche)}::${normalizeLocationKey(city)}::${normalizeStateUf(state).toLowerCase()}`;
}

export function formatCityWithState(city, state = '') {
  const cleanCity = String(city || '').trim();
  const cleanUf = normalizeStateUf(state);
  if (!cleanCity) return '';
  return cleanUf ? `${cleanCity} (${cleanUf})` : cleanCity;
}

export function createExtractedCityRecord(input = {}, nowIso = new Date().toISOString()) {
  const rawStatus = String(input.status || '').trim();
  const status = VALID_STATUS_SET.has(rawStatus)
    ? rawStatus
    : EXTRACTED_CITY_STATUS.EXTRACTED;

  let extractedAt = String(input.extractedAt || '').trim();
  if (status === EXTRACTED_CITY_STATUS.EXTRACTED && !extractedAt) {
    extractedAt = getLocalDateString();
  }

  return {
    id: input.id || generateId('ec'),
    niche: String(input.niche || '').trim(),
    city: String(input.city || '').trim(),
    state: normalizeStateUf(input.state),
    status,
    extractedAt,
    leadsCount: Math.max(0, Math.round(Number(input.leadsCount) || 0)),
    source: String(input.source || '').trim(),
    notes: String(input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function validateExtractedCityInput(input = {}) {
  const errors = {};
  if (!String(input.niche || '').trim()) {
    errors.niche = 'Informe o nicho.';
  }
  if (!String(input.city || '').trim()) {
    errors.city = 'Informe o nome da cidade.';
  }
  const rawState = String(input.state || '').trim();
  if (rawState) {
    const uf = normalizeStateUf(rawState);
    if (uf.length !== 2 || !VALID_UF_SET.has(uf)) {
      errors.state = 'Informe uma UF válida (ex.: SP, MG, PR).';
    }
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

function compareMatchPriority(a, b) {
  const prioA = STATUS_PRIORITY[a.status] || 0;
  const prioB = STATUS_PRIORITY[b.status] || 0;
  if (prioB !== prioA) return prioB - prioA;
  const dateA = a.extractedAt || '';
  const dateB = b.extractedAt || '';
  if (dateB !== dateA) return dateB.localeCompare(dateA);
  return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
}

export function findMatchingExtractedCity(
  records = [],
  { niche = '', city = '', state = '' } = {}
) {
  const nicheKey = normalizeLocationKey(niche);
  const cityKey = normalizeLocationKey(city);
  const uf = normalizeStateUf(state);

  if (!nicheKey || !cityKey || !Array.isArray(records) || records.length === 0) {
    return null;
  }

  const sameNicheAndCity = records.filter(
    (r) =>
      normalizeLocationKey(r?.niche) === nicheKey &&
      normalizeLocationKey(r?.city) === cityKey
  );

  if (sameNicheAndCity.length === 0) return null;

  if (uf) {
    const exactUfMatches = sameNicheAndCity.filter((r) => normalizeStateUf(r.state) === uf);
    if (exactUfMatches.length > 0) {
      return [...exactUfMatches].sort(compareMatchPriority)[0];
    }
    const emptyUfMatches = sameNicheAndCity.filter((r) => !normalizeStateUf(r.state));
    if (emptyUfMatches.length > 0) {
      return [...emptyUfMatches].sort(compareMatchPriority)[0];
    }
    return null;
  }

  return [...sameNicheAndCity].sort(compareMatchPriority)[0];
}

export function checkCityAvailability(
  records = [],
  { niche = '', city = '', state = '' } = {}
) {
  const nicheKey = normalizeLocationKey(niche);
  const cityKey = normalizeLocationKey(city);
  const uf = normalizeStateUf(state);

  if (!nicheKey || !cityKey) {
    return { ready: false, match: null, otherNiches: [] };
  }

  const match = findMatchingExtractedCity(records, { niche, city, state });

  const otherNicheSet = new Map();
  for (const r of Array.isArray(records) ? records : []) {
    if (normalizeLocationKey(r?.city) !== cityKey) continue;
    const rUf = normalizeStateUf(r?.state);
    if (uf && rUf && rUf !== uf) continue;
    const rNicheKey = normalizeLocationKey(r?.niche);
    if (!rNicheKey || rNicheKey === nicheKey) continue;
    if (!otherNicheSet.has(rNicheKey)) {
      otherNicheSet.set(rNicheKey, r.niche.trim());
    }
  }

  return {
    ready: true,
    match,
    otherNiches: Array.from(otherNicheSet.values()).sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

export function summarizeExtractedCities(records = []) {
  let extracted = 0;
  let inProgress = 0;
  let planned = 0;
  let totalLeads = 0;

  for (const r of Array.isArray(records) ? records : []) {
    if (r?.status === EXTRACTED_CITY_STATUS.EXTRACTED) extracted += 1;
    else if (r?.status === EXTRACTED_CITY_STATUS.IN_PROGRESS) inProgress += 1;
    else if (r?.status === EXTRACTED_CITY_STATUS.PLANNED) planned += 1;
    totalLeads += Math.max(0, Math.round(Number(r?.leadsCount) || 0));
  }

  return {
    total: extracted + inProgress + planned,
    extracted,
    inProgress,
    planned,
    totalLeads,
  };
}
