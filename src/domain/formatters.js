const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

export function formatBRL(value) {
  if (value === null || value === undefined || value === '' || Number.isNaN(Number(value))) {
    return '-';
  }
  return brlFormatter.format(Number(value));
}

export function parseCurrencyInput(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  // Aceita "3500", "3.500,00", "R$ 3.500,50", "3500.50"
  let cleaned = trimmed.replace(/[R$\s]/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.includes(',')) {
    cleaned = cleaned.replace(',', '.');
  }
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return Math.round(parsed * 100) / 100;
}

export function formatPercent(numerator, denominator) {
  if (!denominator || denominator <= 0) return '-';
  const pct = (numerator / denominator) * 100;
  return `${pct.toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function getContactDisplayName(contact) {
  const business = (contact?.businessName || '').trim();
  const person = (contact?.contactName || '').trim();
  return business || person || 'Contato sem nome';
}

export function getContactSecondaryName(contact) {
  const business = (contact?.businessName || '').trim();
  const person = (contact?.contactName || '').trim();
  if (business && person && business.toLowerCase() !== person.toLowerCase()) {
    return person;
  }
  return '';
}

/**
 * Retorna URL válida do WhatsApp apenas quando houver número utilizável (>= 10 dígitos).
 * Quando "text" é informado, anexa a mensagem preenchida na URL.
 */
export function getWhatsAppUrl(raw, text = '') {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let baseUrl = null;
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(trimmed)) {
    baseUrl = trimmed;
  } else {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) return null;

    const fullDigits = digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
    baseUrl = `https://wa.me/${fullDigits}`;
  }

  const cleanText = typeof text === 'string' ? text.trim() : '';
  if (!cleanText) return baseUrl;

  const separator = baseUrl.includes('?') ? '&' : '?';
  return `${baseUrl}${separator}text=${encodeURIComponent(cleanText)}`;
}

/**
 * Retorna URL válida do Instagram apenas quando houver handle ou link válido.
 */
export function getInstagramUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-zA-Z0-9._]{1,30})\/?(?:\?.*)?$/i);
  if (urlMatch) {
    return `https://instagram.com/${urlMatch[1]}`;
  }

  const withoutAt = trimmed.startsWith('@') ? trimmed.slice(1) : trimmed;
  if (/^[a-zA-Z0-9._]{1,30}$/.test(withoutAt) && !withoutAt.startsWith('.') && !withoutAt.endsWith('.')) {
    return `https://instagram.com/${withoutAt}`;
  }

  return null;
}

export function formatInstagramDisplay(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const urlMatch = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-zA-Z0-9._]{1,30})\/?(?:\?.*)?$/i);
  if (urlMatch) return `@${urlMatch[1]}`;
  if (/^[a-zA-Z0-9._]{1,30}$/.test(trimmed)) return `@${trimmed}`;
  return trimmed;
}

export function getWebsiteUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getMailtoUrl(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return `mailto:${trimmed}`;
}

/**
 * Extrai canais prováveis do campo único "contact" de backups legados sem descartar o texto original.
 */
export function extractLegacyContactFields(rawContact) {
  const result = {
    instagram: '',
    whatsapp: '',
    email: '',
    legacyContactRaw: typeof rawContact === 'string' ? rawContact.trim() : '',
  };

  if (!result.legacyContactRaw) return result;
  const value = result.legacyContactRaw;

  const emailMatch = value.match(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/);
  if (emailMatch) {
    result.email = emailMatch[0];
  }

  const igUrlMatch = value.match(/(?:https?:\/\/)?(?:www\.)?instagram\.com\/([a-zA-Z0-9._]{1,30})/i);
  if (igUrlMatch) {
    result.instagram = `@${igUrlMatch[1]}`;
  } else {
    const igHandleMatch = value.match(/(?:^|[\s|/,-])(@[a-zA-Z0-9._]{2,30})\b/);
    if (igHandleMatch && !value.includes(`${igHandleMatch[1]}.com`)) {
      result.instagram = igHandleMatch[1];
    }
  }

  const phoneCandidates = value.match(/(?:\+?\d[\d\s().-]{8,}\d)/g);
  if (phoneCandidates && phoneCandidates.length > 0) {
    const firstValid = phoneCandidates.find((c) => {
      const digits = c.replace(/\D/g, '');
      return digits.length >= 10 && digits.length <= 15;
    });
    if (firstValid) {
      result.whatsapp = firstValid.trim();
    }
  }

  return result;
}
