import { DEFAULT_STAGES, WALLETS } from './constants.js';
import { createContactRecord } from './contacts.js';

export const IMPORT_FIELDS = [
  { key: 'businessName', label: 'Nome do negócio / profissional', required: true },
  { key: 'contactName', label: 'Pessoa de contato' },
  { key: 'whatsapp', label: 'WhatsApp / Telefone' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'email', label: 'E-mail' },
  { key: 'website', label: 'Site' },
  { key: 'niche', label: 'Nicho / Categoria' },
  { key: 'leadOrigin', label: 'Origem' },
  { key: 'notes', label: 'Observação / Cidade / Endereço' },
];

function normalizeHeader(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@]+/g, ' ')
    .trim();
}

function normalizePhoneDigits(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 10) return '';
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits;
}

function normalizeInstagramKey(raw) {
  const text = String(raw || '').trim().toLowerCase();
  if (!text) return '';
  const urlMatch = text.match(/instagram\.com\/([a-z0-9._]{1,30})/i);
  if (urlMatch) return urlMatch[1];
  const clean = text.startsWith('@') ? text.slice(1) : text;
  return /^[a-z0-9._]{1,30}$/.test(clean) ? clean : '';
}

function normalizeEmailKey(raw) {
  const text = String(raw || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text : '';
}

function normalizeNameKey(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parser CSV compatível com Google Sheets (vírgula) e Excel em português (ponto e vírgula).
 */
export function parseCsvText(rawText) {
  const cleanText = String(rawText || '').replace(/^\uFEFF/, '');
  if (!cleanText.trim()) return { headers: [], rows: [] };

  // Detecta delimitador dominante na primeira linha fora de aspas
  const firstLineEnd = cleanText.search(/\r?\n/);
  const firstLine = firstLineEnd === -1 ? cleanText : cleanText.slice(0, firstLineEnd);
  let commas = 0;
  let semicolons = 0;
  let inQuotesProbe = false;
  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') inQuotesProbe = !inQuotesProbe;
    else if (!inQuotesProbe && ch === ',') commas += 1;
    else if (!inQuotesProbe && ch === ';') semicolons += 1;
  }
  const delimiter = semicolons > commas ? ';' : ',';

  const matrix = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const next = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      matrix.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      matrix.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim());
    matrix.push(row);
  }

  return normalizeMatrixToTable(matrix);
}

/**
 * Converte matriz de células (vinda de CSV ou read-excel-file) em { headers, rows }.
 */
export function normalizeMatrixToTable(matrix) {
  const nonEmptyRows = (matrix || [])
    .map((r) => (Array.isArray(r) ? r.map((v) => (v === null || v === undefined ? '' : String(v).trim())) : []))
    .filter((r) => r.some((cell) => cell !== ''));

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = nonEmptyRows[0];
  const headers = rawHeaders.map((h, idx) => (h ? h : `Coluna ${idx + 1}`));
  const rows = nonEmptyRows.slice(1).map((r) => {
    const padded = [...r];
    while (padded.length < headers.length) padded.push('');
    return padded;
  });

  return { headers, rows };
}

const HEADER_HINTS = {
  businessName: [
    'nome do negocio',
    'negocio',
    'empresa',
    'clinica',
    'estabelecimento',
    'razao social',
    'nome fantasia',
    'profissional',
    'title',
    'company',
    'business',
    'nome',
    'name',
  ],
  contactName: [
    'pessoa de contato',
    'nome do contato',
    'responsavel',
    'contato',
    'proprietario',
    'socio',
    'pessoa',
    'decisor',
  ],
  whatsapp: [
    'whatsapp',
    'whats',
    'wpp',
    'telefone',
    'celular',
    'fone',
    'tel',
    'phone',
    'numero',
    'mobile',
  ],
  instagram: ['instagram', 'insta', 'ig', 'perfil', '@'],
  email: ['email', 'e mail', 'mail', 'correio'],
  website: ['site', 'website', 'web', 'url', 'dominio', 'link'],
  niche: ['nicho', 'categoria', 'segmento', 'area', 'especialidade', 'category', 'ramo'],
  leadOrigin: ['origem', 'fonte', 'source', 'canal de origem'],
  notes: ['observacao', 'observacoes', 'obs', 'nota', 'notas', 'cidade', 'endereco', 'address', 'city'],
};

/**
 * Detecta automaticamente qual índice de coluna corresponde a cada campo do CRM.
 */
export function autoDetectColumnMapping(headers = []) {
  const normalized = headers.map((h) => normalizeHeader(h));
  const usedIndexes = new Set();
  const mapping = {};

  for (const field of IMPORT_FIELDS) {
    mapping[field.key] = -1;
  }

  // Primeiro tenta correspondência exata, depois por substring
  for (const exactOnly of [true, false]) {
    for (const field of IMPORT_FIELDS) {
      if (mapping[field.key] !== -1) continue;
      const hints = HEADER_HINTS[field.key] || [];
      for (const hint of hints) {
        const idx = normalized.findIndex((h, i) => {
          if (usedIndexes.has(i) || !h) return false;
          return exactOnly ? h === hint : h.includes(hint);
        });
        if (idx !== -1) {
          mapping[field.key] = idx;
          usedIndexes.add(idx);
          break;
        }
      }
    }
  }

  return mapping;
}

/**
 * Gera a prévia da importação com deduplicação contra a base atual e dentro da própria planilha,
 * protegendo contatos marcados como "Não contatar".
 */
export function prepareImportPreview({
  rows = [],
  mapping = {},
  existingContacts = [],
  defaultNiche = '',
  defaultOrigin = '',
  targetWallet = WALLETS.TRIAGE,
  nowIso = new Date().toISOString(),
}) {
  const existingPhones = new Map();
  const existingInstas = new Map();
  const existingEmails = new Map();
  const existingNames = new Map();

  for (const c of existingContacts) {
    const label = c.doNotContact
      ? `Bloqueado (Não contatar em ${c.group})`
      : `Já existe em ${c.group}`;
    const phone = normalizePhoneDigits(c.whatsapp);
    const insta = normalizeInstagramKey(c.instagram);
    const email = normalizeEmailKey(c.email);
    const name = normalizeNameKey(c.businessName || c.contactName);
    if (phone) existingPhones.set(phone, label);
    if (insta) existingInstas.set(insta, label);
    if (email) existingEmails.set(email, label);
    if (name) existingNames.set(name, label);
  }

  const batchPhones = new Set();
  const batchInstas = new Set();
  const batchEmails = new Set();
  const batchNames = new Set();

  const toImport = [];
  const duplicates = [];
  const invalid = [];

  const getCell = (row, fieldKey) => {
    const idx = mapping[fieldKey];
    if (typeof idx !== 'number' || idx < 0 || idx >= row.length) return '';
    return String(row[idx] || '').trim();
  };

  const finalWallet =
    targetWallet === WALLETS.PROSPECTION ? WALLETS.PROSPECTION : WALLETS.TRIAGE;
  const initialStage = (DEFAULT_STAGES[finalWallet] || ['Para avaliar'])[0];

  rows.forEach((row, index) => {
    const lineNumber = index + 2; // linha 1 é cabeçalho
    const businessName = getCell(row, 'businessName');
    const contactName = getCell(row, 'contactName');
    const whatsapp = getCell(row, 'whatsapp');
    const instagram = getCell(row, 'instagram');
    const email = getCell(row, 'email');
    const website = getCell(row, 'website');
    const niche = getCell(row, 'niche') || defaultNiche.trim();
    const leadOrigin = getCell(row, 'leadOrigin') || defaultOrigin.trim();
    const notes = getCell(row, 'notes');

    if (!businessName && !contactName) {
      invalid.push({ lineNumber, reason: 'Sem nome do negócio ou da pessoa' });
      return;
    }

    const phoneKey = normalizePhoneDigits(whatsapp);
    const instaKey = normalizeInstagramKey(instagram);
    const emailKey = normalizeEmailKey(email);
    const nameKey = normalizeNameKey(businessName || contactName);

    let duplicateReason = '';
    if (phoneKey && existingPhones.has(phoneKey)) {
      duplicateReason = existingPhones.get(phoneKey);
    } else if (instaKey && existingInstas.has(instaKey)) {
      duplicateReason = existingInstas.get(instaKey);
    } else if (emailKey && existingEmails.has(emailKey)) {
      duplicateReason = existingEmails.get(emailKey);
    } else if (nameKey && existingNames.has(nameKey)) {
      duplicateReason = existingNames.get(nameKey);
    } else if (
      (phoneKey && batchPhones.has(phoneKey)) ||
      (instaKey && batchInstas.has(instaKey)) ||
      (emailKey && batchEmails.has(emailKey)) ||
      (nameKey && batchNames.has(nameKey))
    ) {
      duplicateReason = 'Duplicado na própria planilha';
    }

    if (duplicateReason) {
      duplicates.push({
        lineNumber,
        name: businessName || contactName,
        reason: duplicateReason,
      });
      return;
    }

    if (phoneKey) batchPhones.add(phoneKey);
    if (instaKey) batchInstas.add(instaKey);
    if (emailKey) batchEmails.add(emailKey);
    if (nameKey) batchNames.add(nameKey);

    const record = createContactRecord(
      {
        businessName: businessName || contactName,
        contactName: businessName ? contactName : '',
        niche,
        group: finalWallet,
        stage: initialStage,
        whatsapp,
        instagram,
        email,
        website,
        leadOrigin,
        qualification: notes ? { businessSummary: notes } : {},
      },
      nowIso
    );

    toImport.push(record);
  });

  return { toImport, duplicates, invalid };
}
