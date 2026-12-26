import { WALLETS } from './constants.js';
import { classifyFollowupStrategy, generateId } from './contacts.js';
import { formatBRL } from './formatters.js';

export const TEMPLATE_CATEGORIES = [
  'Primeira abordagem',
  'Follow-up 1',
  'Follow-up 2',
  'Break-up',
  'Envio de prévia',
  'Envio de proposta',
  'Quebra de objeção',
  'Boas-vindas / Briefing',
  'Aprovação',
  'Entrega de projeto',
  'Confirmação de pagamento',
  'Lembrete de pagamento',
  'Pós-venda / Indicação',
  'Geral',
];

export const TEMPLATE_VARIABLES = [
  { token: '{{saudacao}}', key: 'saudacao', label: 'Saudação', description: 'Bom dia, Boa tarde ou Boa noite' },
  { token: '{{nome}}', key: 'nome', label: 'Primeiro nome', description: 'Primeiro nome do contato ou nome do negócio' },
  { token: '{{nome_completo}}', key: 'nome_completo', label: 'Nome completo', description: 'Nome completo da pessoa de contato' },
  { token: '{{negocio}}', key: 'negocio', label: 'Negócio', description: 'Nome do negócio ou empresa' },
  { token: '{{nicho}}', key: 'nicho', label: 'Nicho', description: 'Nicho cadastrado no lead' },
  { token: '{{solucao}}', key: 'solucao', label: 'Solução', description: 'Serviço contratado ou solução de interesse' },
  { token: '{{link_previa}}', key: 'link_previa', label: 'Link da prévia', description: 'URL da prévia enviada' },
  { token: '{{link_proposta}}', key: 'link_proposta', label: 'Link da proposta', description: 'URL da proposta enviada' },
  { token: '{{site}}', key: 'site', label: 'Site atual', description: 'Site cadastrado do lead' },
  { token: '{{valor}}', key: 'valor', label: 'Valor', description: 'Valor contratado ou negociado em R$' },
];

export const TEMPLATE_IMPORT_FIELDS = [
  { key: 'category', label: 'Etapa / Momento' },
  { key: 'title', label: 'Título' },
  { key: 'body', label: 'Mensagem', required: true },
  { key: 'channel', label: 'Canal' },
  { key: 'niche', label: 'Nicho' },
  { key: 'notes', label: 'Observação' },
  { key: 'isFavorite', label: 'Favorito' },
];

export const STARTER_TEMPLATES = [
  {
    category: 'Primeira abordagem',
    title: 'Primeira abordagem consultiva',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Tudo bem?\n\nEstava pesquisando negócios de {{nicho}} e encontrei a {{negocio}}. Notei uma oportunidade prática para fortalecer a presença digital de vocês e facilitar o contato de novos clientes.\n\nPosso te enviar uma ideia rápida de melhoria para você avaliar sem compromisso?',
    notes: 'Adapte citando um ponto real que você observou no perfil ou site do lead.',
    isFavorite: true,
    sortOrder: 1,
  },
  {
    category: 'Follow-up 1',
    title: 'Follow-up 1 curto e leve',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Passando rapidinho para saber se você conseguiu ver minha última mensagem sobre a {{negocio}}.\n\nSe fizer sentido conversar, fico à disposição por aqui.',
    notes: 'Ideal de 2 a 4 dias após a primeira abordagem sem resposta.',
    isFavorite: true,
    sortOrder: 2,
  },
  {
    category: 'Follow-up 2',
    title: 'Follow-up 2 gerando valor',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Voltei rapidinho porque separei um ponto específico sobre como empresas de {{nicho}} têm captado mais contatos qualificados com {{solucao}}.\n\nQuer que eu te mande um resumo direto de 2 linhas por aqui?',
    notes: 'Mude o ângulo em relação ao Follow-up 1, oferecendo uma ideia concreta.',
    isFavorite: false,
    sortOrder: 3,
  },
  {
    category: 'Break-up',
    title: 'Encerramento cordial (Break-up)',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Como não tivemos retorno, vou imaginar que fortalecer o digital da {{negocio}} não é prioridade neste momento.\n\nVou encerrar meus acompanhamentos por aqui para não te incomodar. Se mais para frente fizer sentido retomar, é só me chamar. Ótimos negócios para vocês!',
    notes: 'Último contato da cadência. Mantém a porta aberta com respeito.',
    isFavorite: true,
    sortOrder: 4,
  },
  {
    category: 'Envio de prévia',
    title: 'Envio de prévia personalizada',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Preparei uma prévia inicial pensando na {{negocio}} para você visualizar na prática como pode ficar:\n\n{{link_previa}}\n\nDá uma olhada quando puder e me diz o que achou da estrutura e da apresentação!',
    notes: 'Use apenas depois de preencher o link da prévia na ficha do lead.',
    isFavorite: false,
    sortOrder: 5,
  },
  {
    category: 'Envio de proposta',
    title: 'Envio de proposta comercial',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Conforme conversamos, segue a proposta para {{solucao}} da {{negocio}}:\n\n{{link_proposta}}\n\nO investimento previsto é de {{valor}}. Qualquer dúvida sobre escopo, prazo ou forma de pagamento, me chama por aqui que ajustamos juntos.',
    notes: 'Revise o link da proposta e o valor negociado antes de enviar.',
    isFavorite: false,
    sortOrder: 6,
  },
  {
    category: 'Quebra de objeção',
    title: 'Resposta para "vou pensar"',
    channel: 'WhatsApp',
    niche: '',
    body: 'Perfeito, {{nome}}! É super importante avaliar com calma.\n\nSó para eu conseguir te ajudar melhor: ficou alguma dúvida sobre o escopo de {{solucao}}, sobre o prazo ou sobre a forma de pagamento de {{valor}}?',
    notes: 'Ajuda a identificar a objeção real sem pressionar o cliente.',
    isFavorite: false,
    sortOrder: 7,
  },
  {
    category: 'Boas-vindas / Briefing',
    title: 'Boas-vindas e início do briefing',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Que ótimo ter a {{negocio}} como cliente da GDS Digital!\n\nPara começarmos {{solucao}} do jeito certo, vou precisar de algumas informações rápidas (identidade visual, principais serviços e diferenciais). Posso te enviar o formulário de briefing agora?',
    notes: 'Envie logo após o fechamento da venda.',
    isFavorite: false,
    sortOrder: 8,
  },
  {
    category: 'Aprovação',
    title: 'Pedido de aprovação do projeto',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! A primeira versão de {{solucao}} da {{negocio}} está pronta para sua revisão:\n\n{{link_previa}}\n\nDá uma conferida nos textos, imagens e botões. Se precisar de algum ajuste, me manda em lista por aqui que já atualizo para publicarmos!',
    notes: 'Peça os ajustes consolidados em uma única mensagem para agilizar a aprovação.',
    isFavorite: false,
    sortOrder: 9,
  },
  {
    category: 'Entrega de projeto',
    title: 'Entrega final do projeto no ar',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Projeto finalizado e no ar!\n\nVocê já pode conferir {{solucao}} da {{negocio}} em: {{site}}\n\nFico à disposição caso precise de qualquer suporte nos próximos dias. Foi um prazer trabalhar com você nesse projeto!',
    notes: 'Confira se o link do site e o certificado SSL estão ativos antes de enviar.',
    isFavorite: true,
    sortOrder: 10,
  },
  {
    category: 'Confirmação de pagamento',
    title: 'Confirmação de pagamento recebido',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Confirmamos o recebimento do pagamento de {{valor}} referente a {{solucao}} da {{negocio}}.\n\nMuito obrigado pela confiança! Seguimos com os próximos passos combinados e qualquer novidade te aviso por aqui.',
    notes: 'Adapte o valor quando se tratar de parcela específica.',
    isFavorite: false,
    sortOrder: 11,
  },
  {
    category: 'Pós-venda / Indicação',
    title: 'Acompanhamento pós-venda e indicação',
    channel: 'WhatsApp',
    niche: '',
    body: '{{saudacao}}, {{nome}}! Como têm sido os resultados com {{solucao}} da {{negocio}}?\n\nSe estiver tudo funcionando bem e você lembrar de algum parceiro ou empresário que também precise melhorar a presença digital, fico muito grato pela indicação!',
    notes: 'Ideal de 15 a 30 dias após a entrega do projeto.',
    isFavorite: false,
    sortOrder: 12,
  },
];

function normalizeKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseFavoriteValue(raw) {
  if (typeof raw === 'boolean') return raw;
  const text = normalizeKey(raw);
  return ['sim', 's', 'true', '1', 'favorito', 'fav', 'x', 'yes', 'y'].includes(text);
}

export function createTemplateRecord(input = {}, nowIso = new Date().toISOString()) {
  const cleanBody = String(input.body || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();
  const parsedSort = Number(input.sortOrder);

  return {
    id: input.id || generateId('tpl'),
    title: String(input.title || '').trim(),
    category: String(input.category || '').trim() || 'Geral',
    channel: String(input.channel || '').trim(),
    niche: String(input.niche || '').trim(),
    body: cleanBody,
    notes: String(input.notes || '').trim(),
    isFavorite: Boolean(input.isFavorite),
    sortOrder: Number.isFinite(parsedSort) ? Math.round(parsedSort) : 0,
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function validateTemplateInput(input = {}) {
  const errors = {};
  if (!String(input.title || '').trim()) {
    errors.title = 'Informe um título para o template.';
  }
  if (!String(input.body || '').trim()) {
    errors.body = 'Informe o texto da mensagem.';
  }
  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getTimeGreeting(date = new Date()) {
  const hour = date instanceof Date && !Number.isNaN(date.getTime()) ? date.getHours() : 12;
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function renderTemplateForContact(body, contact = null, { now = new Date() } = {}) {
  const source = String(body || '');
  if (!contact) {
    return { text: source, missingVariables: [] };
  }

  const fullName = String(contact.contactName || '').trim();
  const businessName = String(contact.businessName || '').trim();
  const firstName = fullName ? fullName.split(/\s+/)[0] : businessName;
  const rawValue =
    Number(contact.contractedValue) > 0
      ? Number(contact.contractedValue)
      : Number(contact.negotiatedValue) > 0
        ? Number(contact.negotiatedValue)
        : null;

  const valueMap = {
    saudacao: getTimeGreeting(now),
    nome: firstName,
    nome_completo: fullName,
    negocio: businessName,
    nicho: String(contact.niche || '').trim(),
    solucao: String(contact.contractedService || contact.solutionInterest || '').trim(),
    link_previa: String(contact.previewUrl || '').trim(),
    link_proposta: String(contact.proposalUrl || '').trim(),
    site: String(contact.website || '').trim(),
    valor: rawValue !== null ? formatBRL(rawValue) : '',
  };

  const missingSet = new Set();
  const text = source.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, rawKey) => {
    const key = String(rawKey || '').toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(valueMap, key)) {
      return match;
    }
    const resolved = valueMap[key];
    if (resolved) return resolved;
    missingSet.add(key);
    return `[${key}]`;
  });

  return {
    text,
    missingVariables: Array.from(missingSet),
  };
}

export function suggestTemplateCategoriesForContact(contact) {
  if (!contact) return [];
  const suggested = [];
  const seen = new Set();
  const push = (cat) => {
    const key = normalizeKey(cat);
    if (!key || seen.has(key)) return;
    seen.add(key);
    suggested.push(cat);
  };

  const strategy = classifyFollowupStrategy(contact);
  if (strategy === 'followup_1') push('Follow-up 1');
  if (strategy === 'followup_2') push('Follow-up 2');
  if (strategy === 'break_up') push('Break-up');

  const actionNorm = normalizeKey(contact.nextAction || '');
  if (actionNorm) {
    if (/\b(pagament|pix|parcela|boleto|cobranc|fatura)\b/.test(actionNorm)) {
      push('Lembrete de pagamento');
      push('Confirmação de pagamento');
    }
    if (/\b(entreg|no ar|publica)\b/.test(actionNorm)) {
      push('Entrega de projeto');
    }
    if (/\b(previa|demo|prototipo)\b/.test(actionNorm)) {
      push('Envio de prévia');
    }
    if (/\b(proposta|orcamento)\b/.test(actionNorm)) {
      push('Envio de proposta');
    }
    if (/\b(briefing|boas vindas|onboarding)\b/.test(actionNorm)) {
      push('Boas-vindas / Briefing');
    }
    if (/\b(aprovac|revisao|ajuste)\b/.test(actionNorm)) {
      push('Aprovação');
    }
  }

  const group = contact.group || '';
  const stageNorm = normalizeKey(contact.stage || '');

  if (group === WALLETS.TRIAGE || stageNorm === 'a abordar') {
    push('Primeira abordagem');
  } else if (stageNorm === 'abordado') {
    push('Follow-up 1');
    push('Follow-up 2');
    push('Break-up');
  } else if (stageNorm === 'em conversa') {
    push('Quebra de objeção');
    push('Envio de prévia');
    push('Envio de proposta');
  } else if (stageNorm === 'previa enviada') {
    push('Envio de prévia');
    push('Follow-up 1');
    push('Envio de proposta');
  } else if (stageNorm === 'proposta enviada') {
    push('Envio de proposta');
    push('Quebra de objeção');
    push('Follow-up 1');
  } else if (stageNorm === 'briefing') {
    push('Boas-vindas / Briefing');
    push('Confirmação de pagamento');
  } else if (stageNorm === 'desenvolvimento') {
    push('Aprovação');
    push('Confirmação de pagamento');
  } else if (stageNorm === 'aprovacao') {
    push('Aprovação');
    push('Entrega de projeto');
  } else if (stageNorm === 'entregue') {
    push('Entrega de projeto');
    push('Confirmação de pagamento');
    push('Pós-venda / Indicação');
  } else if (stageNorm === 'pos venda') {
    push('Pós-venda / Indicação');
    push('Lembrete de pagamento');
  }

  return suggested;
}

export function rankTemplatesForContact(templates = [], contact = null) {
  const list = Array.isArray(templates) ? templates : [];
  if (!contact) {
    const sorted = [...list].sort((a, b) => {
      if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
      if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
      return String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR');
    });
    return { suggested: [], others: sorted, suggestedCategories: [] };
  }

  const suggestedCategories = suggestTemplateCategoriesForContact(contact);
  const categoryRank = new Map(suggestedCategories.map((cat, idx) => [normalizeKey(cat), idx]));
  const contactChannel = normalizeKey(contact.approachChannel || '');
  const contactNiche = normalizeKey(contact.niche || '');

  const compareWithinGroup = (a, b, useCategoryRank) => {
    if (useCategoryRank) {
      const rankA = categoryRank.get(normalizeKey(a.category)) ?? 999;
      const rankB = categoryRank.get(normalizeKey(b.category)) ?? 999;
      if (rankA !== rankB) return rankA - rankB;
    }

    const channelMatchA = contactChannel && normalizeKey(a.channel) === contactChannel ? 1 : 0;
    const channelMatchB = contactChannel && normalizeKey(b.channel) === contactChannel ? 1 : 0;
    if (channelMatchA !== channelMatchB) return channelMatchB - channelMatchA;

    const nicheMatchA = contactNiche && normalizeKey(a.niche) === contactNiche ? 1 : 0;
    const nicheMatchB = contactNiche && normalizeKey(b.niche) === contactNiche ? 1 : 0;
    if (nicheMatchA !== nicheMatchB) return nicheMatchB - nicheMatchA;

    if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
    if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
    return String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR');
  };

  const suggested = [];
  const others = [];

  for (const tpl of list) {
    if (categoryRank.has(normalizeKey(tpl.category))) {
      suggested.push(tpl);
    } else {
      others.push(tpl);
    }
  }

  suggested.sort((a, b) => compareWithinGroup(a, b, true));
  others.sort((a, b) => compareWithinGroup(a, b, false));

  return { suggested, others, suggestedCategories };
}

const TEMPLATE_HEADER_HINTS = {
  body: [
    'template whatsapp',
    'template mensagem',
    'template instagram',
    'template email',
    'modelo whatsapp',
    'modelo mensagem',
    'mensagem',
    'texto',
    'conteudo',
    'corpo',
    'copy',
    'script',
    'template',
    'modelo',
    'body',
    'message',
  ],
  category: ['etapa', 'momento', 'categoria', 'estagio', 'fase', 'category', 'stage'],
  title: ['titulo', 'nome', 'assunto', 'subetapa', 'situacao', 'cenario', 'title', 'name'],
  channel: ['canal', 'plataforma', 'meio', 'channel'],
  niche: ['nicho', 'segmento', 'categoria de nicho', 'area', 'niche'],
  notes: [
    'observacao',
    'observacoes',
    'obs',
    'nota',
    'notas',
    'dica',
    'quando usar',
    'objetivo',
    'gatilho',
    'instrucao',
    'instrucoes',
    'notes',
  ],
  isFavorite: ['favorito', 'favorita', 'destaque', 'favorite', 'star'],
};

const TEMPLATE_DETECT_ORDER = ['body', 'category', 'title', 'channel', 'niche', 'notes', 'isFavorite'];

export function inferChannelFromHeader(headerName = '') {
  const norm = normalizeKey(headerName);
  if (!norm) return '';
  if (norm.includes('whatsapp') || norm.includes('wpp') || norm.includes('whats')) {
    return 'WhatsApp';
  }
  if (norm.includes('instagram') || norm.includes('insta') || norm.includes('direct')) {
    return 'Instagram';
  }
  if (norm.includes('email') || norm.includes('e mail')) {
    return 'E-mail';
  }
  if (norm.includes('ligacao') || norm.includes('telefone')) {
    return 'Ligação';
  }
  return '';
}

function buildAutoTitleFromRow(category, body) {
  const cleanCategory = String(category || '').trim();
  if (cleanCategory && normalizeKey(cleanCategory) !== 'geral') {
    return cleanCategory;
  }
  const firstLine = String(body || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean) || '';
  if (!firstLine) return 'Template importado';
  if (firstLine.length <= 48) return firstLine;
  const sliced = firstLine.slice(0, 48);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 20 ? sliced.slice(0, lastSpace) : sliced).trim();
}

export function autoDetectTemplateColumnMapping(headers = []) {
  const normalized = headers.map((h) => normalizeKey(h));
  const usedIndexes = new Set();
  const mapping = {};

  for (const field of TEMPLATE_IMPORT_FIELDS) {
    mapping[field.key] = -1;
  }

  for (const exactOnly of [true, false]) {
    for (const fieldKey of TEMPLATE_DETECT_ORDER) {
      if (mapping[fieldKey] !== -1) continue;
      const hints = TEMPLATE_HEADER_HINTS[fieldKey] || [];
      for (const hint of hints) {
        const idx = normalized.findIndex((h, i) => {
          if (usedIndexes.has(i) || !h) return false;
          return exactOnly ? h === hint : h.includes(hint);
        });
        if (idx !== -1) {
          mapping[fieldKey] = idx;
          usedIndexes.add(idx);
          break;
        }
      }
    }
  }

  return mapping;
}

export function getTemplateIdentityKey(category, title) {
  return `${normalizeKey(category || 'Geral')}::${normalizeKey(title || '')}`;
}

export function prepareTemplateImportPreview({
  rows = [],
  headers = [],
  mapping = {},
  existingTemplates = [],
  conflictMode = 'update',
  nowIso = new Date().toISOString(),
}) {
  const existingByKey = new Map();
  for (const tpl of existingTemplates) {
    const key = getTemplateIdentityKey(tpl.category, tpl.title);
    if (!existingByKey.has(key)) {
      existingByKey.set(key, tpl);
    }
  }

  const seenInFile = new Set();
  const toCreate = [];
  const toUpdate = [];
  const skipped = [];
  const invalid = [];
  const titleColumnMapped = typeof mapping.title === 'number' && mapping.title >= 0;
  const inferredChannel =
    (typeof mapping.channel !== 'number' || mapping.channel < 0) &&
    typeof mapping.body === 'number' &&
    mapping.body >= 0
      ? inferChannelFromHeader(headers[mapping.body] || '')
      : '';

  const getCell = (row, fieldKey) => {
    const idx = mapping[fieldKey];
    if (typeof idx !== 'number' || idx < 0 || idx >= row.length) return '';
    return String(row[idx] ?? '').trim();
  };

  rows.forEach((row, index) => {
    const rowNumber = index + 2;
    let title = getCell(row, 'title');
    const body = getCell(row, 'body');
    const category = getCell(row, 'category') || 'Geral';
    const channel = getCell(row, 'channel') || inferredChannel;
    const niche = getCell(row, 'niche');
    const notes = getCell(row, 'notes');
    const rawFav = getCell(row, 'isFavorite');

    if (!titleColumnMapped) {
      if (!String(body || '').trim()) {
        invalid.push({
          rowNumber,
          title: '(sem mensagem)',
          reason: 'Informe o texto da mensagem.',
        });
        return;
      }
      const baseTitle = buildAutoTitleFromRow(category, body);
      title = baseTitle;
      let suffix = 2;
      while (seenInFile.has(getTemplateIdentityKey(category, title))) {
        title = `${baseTitle} (${suffix})`;
        suffix += 1;
      }
    } else {
      const validation = validateTemplateInput({ title, body });
      if (!validation.valid) {
        invalid.push({
          rowNumber,
          title: title || '(sem título)',
          reason: Object.values(validation.errors).join(' '),
        });
        return;
      }
    }

    const identityKey = getTemplateIdentityKey(category, title);
    if (seenInFile.has(identityKey)) {
      skipped.push({
        rowNumber,
        category,
        title,
        reason: 'Duplicado dentro da própria planilha.',
      });
      return;
    }
    seenInFile.add(identityKey);

    const existing = existingByKey.get(identityKey);
    const isFavorite = rawFav ? parseFavoriteValue(rawFav) : Boolean(existing?.isFavorite);

    if (conflictMode === 'replace') {
      toCreate.push(
        createTemplateRecord(
          {
            title,
            category,
            channel,
            niche,
            body,
            notes,
            isFavorite: rawFav ? parseFavoriteValue(rawFav) : false,
            sortOrder: index + 1,
          },
          nowIso
        )
      );
      return;
    }

    if (existing) {
      if (conflictMode === 'skip') {
        skipped.push({
          rowNumber,
          category,
          title,
          reason: 'Já existe na biblioteca.',
        });
        return;
      }

      toUpdate.push(
        createTemplateRecord(
          {
            id: existing.id,
            title,
            category,
            channel,
            niche,
            body,
            notes,
            isFavorite,
            sortOrder: existing.sortOrder || index + 1,
            createdAt: existing.createdAt,
            updatedAt: nowIso,
          },
          nowIso
        )
      );
      return;
    }

    toCreate.push(
      createTemplateRecord(
        {
          title,
          category,
          channel,
          niche,
          body,
          notes,
          isFavorite: rawFav ? parseFavoriteValue(rawFav) : false,
          sortOrder: existingTemplates.length + toCreate.length + 1,
        },
        nowIso
      )
    );
  });

  return {
    toCreate,
    toUpdate,
    skipped,
    invalid,
    replaceAll: conflictMode === 'replace',
    totalRows: rows.length,
  };
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildTemplatesCsv(templates = [], { includeBom = true } = {}) {
  const header = ['Etapa', 'Título', 'Canal', 'Nicho', 'Mensagem', 'Observação', 'Favorito'];
  const lines = [header.join(';')];

  for (const tpl of templates) {
    const row = [
      tpl.category || 'Geral',
      tpl.title || '',
      tpl.channel || '',
      tpl.niche || '',
      tpl.body || '',
      tpl.notes || '',
      tpl.isFavorite ? 'Sim' : 'Não',
    ];
    lines.push(row.map(escapeCsvCell).join(';'));
  }

  const content = lines.join('\r\n');
  return includeBom ? `\uFEFF${content}` : content;
}

export function buildStarterTemplatesRecords(nowIso = new Date().toISOString()) {
  return STARTER_TEMPLATES.map((tpl, idx) =>
    createTemplateRecord(
      {
        ...tpl,
        sortOrder: tpl.sortOrder || idx + 1,
      },
      nowIso
    )
  );
}

export function buildStarterTemplateCsv() {
  return buildTemplatesCsv(STARTER_TEMPLATES, { includeBom: true });
}

export function downloadCsvFile(filename, content) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
