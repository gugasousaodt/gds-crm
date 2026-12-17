const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Retorna a data local no formato YYYY-MM-DD (nunca usa toISOString para evitar deslocamento UTC à noite no Brasil).
 */
export function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidLocalDate(value) {
  if (typeof value !== 'string') return false;
  const match = LOCAL_DATE_REGEX.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(year, month - 1, day);
  return (
    probe.getFullYear() === year &&
    probe.getMonth() === month - 1 &&
    probe.getDate() === day
  );
}

export function parseLocalDate(ymd) {
  if (!isValidLocalDate(ymd)) return null;
  const [year, month, day] = ymd.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addLocalDays(ymd, days) {
  const base = parseLocalDate(ymd);
  if (!base) return '';
  base.setDate(base.getDate() + days);
  return getLocalDateString(base);
}

export function getNextMonday(fromYmd = getLocalDateString()) {
  const base = parseLocalDate(fromYmd) || new Date();
  const dayOfWeek = base.getDay(); // 0 domingo, 1 segunda
  const daysUntilMonday = dayOfWeek === 0 ? 1 : 8 - dayOfWeek;
  base.setDate(base.getDate() + daysUntilMonday);
  return getLocalDateString(base);
}

/**
 * Diferença em dias inteiros entre duas datas locais (toYmd - fromYmd).
 * Usa meio-dia UTC dos componentes civis para ficar imune a horário de verão.
 */
export function diffLocalDays(fromYmd, toYmd) {
  if (!isValidLocalDate(fromYmd) || !isValidLocalDate(toYmd)) return null;
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd, 12, 0, 0);
  const toUtc = Date.UTC(ty, tm - 1, td, 12, 0, 0);
  return Math.round((toUtc - fromUtc) / 86400000);
}

export function formatLocalDateLong(date = new Date()) {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatLocalDateShort(ymd, includeYearIfDifferent = true, todayYmd = getLocalDateString()) {
  const date = parseLocalDate(ymd);
  if (!date) return '';
  const todayYear = Number(todayYmd.slice(0, 4));
  const options =
    includeYearIfDifferent && date.getFullYear() === todayYear
      ? { day: '2-digit', month: '2-digit' }
      : { day: '2-digit', month: '2-digit', year: 'numeric' };
  return new Intl.DateTimeFormat('pt-BR', options).format(date);
}

/**
 * Retorna texto legível + severidade para prazos de retorno.
 * Atraso sempre carrega indicação textual explícita além da cor.
 */
export function describeDueDate(ymd, todayYmd = getLocalDateString()) {
  if (!ymd || !isValidLocalDate(ymd)) {
    return {
      status: 'none',
      label: 'Sem data definida',
      shortLabel: 'Sem data',
      daysDelta: null,
    };
  }

  const delta = diffLocalDays(todayYmd, ymd);
  const dateShort = formatLocalDateShort(ymd, true, todayYmd);

  if (delta < 0) {
    const overdueDays = Math.abs(delta);
    const label =
      overdueDays === 1
        ? `Atrasado há 1 dia (${dateShort})`
        : `Atrasado há ${overdueDays} dias (${dateShort})`;
    return {
      status: 'overdue',
      label,
      shortLabel: overdueDays === 1 ? 'Atrasado (1d)' : `Atrasado (${overdueDays}d)`,
      daysDelta: delta,
    };
  }

  if (delta === 0) {
    return {
      status: 'today',
      label: `Hoje (${dateShort})`,
      shortLabel: 'Hoje',
      daysDelta: 0,
    };
  }

  if (delta === 1) {
    return {
      status: 'upcoming',
      label: `Amanhã (${dateShort})`,
      shortLabel: 'Amanhã',
      daysDelta: 1,
    };
  }

  return {
    status: 'upcoming',
    label: dateShort,
    shortLabel: dateShort,
    daysDelta: delta,
  };
}

export function formatEventTimestamp(isoString) {
  if (!isoString) return 'Data não informada (histórico importado)';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Data inválida';
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function getEventLocalDate(isoString) {
  if (!isoString) return null;
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return null;
  return getLocalDateString(date);
}

export function getDateRangeForPeriod(periodKey, customStart = '', customEnd = '', todayYmd = getLocalDateString()) {
  if (periodKey === 'today') {
    return { start: todayYmd, end: todayYmd, label: 'Hoje' };
  }
  if (periodKey === 'all') {
    return { start: null, end: null, label: 'Todo o período' };
  }
  if (periodKey === '7d') {
    return {
      start: addLocalDays(todayYmd, -6),
      end: todayYmd,
      label: 'Últimos 7 dias',
    };
  }
  if (periodKey === '30d') {
    return {
      start: addLocalDays(todayYmd, -29),
      end: todayYmd,
      label: 'Últimos 30 dias',
    };
  }
  if (periodKey === '90d') {
    return {
      start: addLocalDays(todayYmd, -89),
      end: todayYmd,
      label: 'Últimos 90 dias',
    };
  }
  if (periodKey === 'month') {
    const start = `${todayYmd.slice(0, 7)}-01`;
    return {
      start,
      end: todayYmd,
      label: 'Este mês',
    };
  }
  if (periodKey === 'custom') {
    return {
      start: isValidLocalDate(customStart) ? customStart : null,
      end: isValidLocalDate(customEnd) ? customEnd : null,
      label: 'Período personalizado',
    };
  }
  return {
    start: addLocalDays(todayYmd, -29),
    end: todayYmd,
    label: 'Últimos 30 dias',
  };
}
