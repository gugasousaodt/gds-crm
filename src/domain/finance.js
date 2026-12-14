import { generateId } from './contacts.js';
import { addLocalDays, diffLocalDays, getLocalDateString, isValidLocalDate } from './dates.js';

export const SALE_STATUSES = [
  'Fechada',
  'Entrada recebida',
  'Em produção',
  'Entregue',
  'Concluída',
  'Cancelada',
];

export const RECOGNIZED_SALE_STATUSES = [
  'Fechada',
  'Entrada recebida',
  'Em produção',
  'Entregue',
  'Concluída',
];

export const PAYMENT_METHODS = ['PIX', 'Cartão', 'Boleto', 'Transferência', 'Dinheiro'];

export const EXPENSE_TYPES = ['Custo direto', 'Operacional fixa', 'Operacional variável'];

export const RECURRENCE_STATUSES = ['Ativa', 'Pausada', 'Encerrada'];

export const SUGGESTED_EXPENSE_CATEGORIES = [
  'Ferramentas',
  'Domínio e hospedagem',
  'Tráfego pago',
  'Freelancer / Terceiros',
  'Impostos e taxas',
  'Estrutura e escritório',
  'Marketing',
  'Outros',
];

export const SUGGESTED_SALE_CHANNELS = [
  'Prospecção ativa',
  'WhatsApp',
  'Instagram',
  'Indicação',
  'Upsell',
  'Orgânico',
  'Tráfego pago',
];

export const SUGGESTED_PRODUCT_CATEGORIES = [
  'Serviço digital',
  'Recorrência',
  'Automação',
  'Consultoria',
  'Outros',
];

export function roundMoney(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function getMonthKey(ymd = getLocalDateString()) {
  if (typeof ymd === 'string' && /^\d{4}-\d{2}/.test(ymd)) {
    return ymd.slice(0, 7);
  }
  return getLocalDateString().slice(0, 7);
}

export function getMonthDateRange(monthKey) {
  const [yearStr, monthStr] = String(monthKey || getMonthKey()).split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const lastDay = new Date(year, month, 0).getDate();
  const start = `${yearStr}-${String(month).padStart(2, '0')}-01`;
  const end = `${yearStr}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { start, end, year, month, daysInMonth: lastDay };
}

export function formatMonthLabel(monthKey) {
  if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return '';
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1, 1);
  const label = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatMonthShort(monthIndex1Based) {
  const date = new Date(2026, monthIndex1Based - 1, 1);
  return new Intl.DateTimeFormat('pt-BR', { month: 'short' }).format(date).replace(/\.$/, '');
}

export function getPreviousMonthKey(monthKey) {
  const [year, month] = String(monthKey || getMonthKey()).split('-').map(Number);
  const d = new Date(year, month - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getNextMonthKey(monthKey) {
  const [year, month] = String(monthKey || getMonthKey()).split('-');
  const d = new Date(Number(year), Number(month), 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getNextSequentialCode(items = [], prefix = 'V', padLength = 4) {
  const regex = new RegExp(`^${prefix}(\\d+)$`, 'i');
  let max = 0;
  for (const item of items) {
    const match = regex.exec(String(item?.code || '').trim());
    if (match) {
      const num = Number(match[1]);
      if (num > max) max = num;
    }
  }
  return `${prefix}${String(max + 1).padStart(padLength, '0')}`;
}

export function createProductRecord(input, existingProducts = [], nowIso = new Date().toISOString()) {
  return {
    id: input.id || generateId('prod'),
    code: (input.code || getNextSequentialCode(existingProducts, 'P', 3)).trim(),
    name: (input.name || '').trim(),
    category: (input.category || 'Serviço digital').trim(),
    active: input.active !== false,
    referenceMargin:
      input.referenceMargin !== undefined && input.referenceMargin !== null && input.referenceMargin !== ''
        ? Math.max(0, Math.min(1, Number(input.referenceMargin)))
        : 1,
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function createProductPriceRecord(input, nowIso = new Date().toISOString()) {
  return {
    id: input.id || generateId('prc'),
    productId: input.productId,
    startsOn: (input.startsOn || getLocalDateString()).trim(),
    endsOn: (input.endsOn || '').trim(),
    listPrice: roundMoney(input.listPrice),
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
  };
}

export function createMonthlyGoalRecord(input, nowIso = new Date().toISOString()) {
  return {
    id: input.id || generateId('goal'),
    monthKey: getMonthKey(input.monthKey),
    productId: input.productId,
    targetQuantity: Math.max(0, Number(input.targetQuantity) || 0),
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function createSaleRecord(input, existingSales = [], nowIso = new Date().toISOString()) {
  const quantity = Math.max(1, Number(input.quantity) || 1);
  const listPrice = roundMoney(input.listPrice);
  const discount = Math.max(0, roundMoney(input.discount || 0));
  const surcharge = Math.max(0, roundMoney(input.surcharge || 0));
  const computedTotal = Math.max(0, roundMoney(quantity * listPrice - discount + surcharge));
  const totalValue =
    input.totalValue !== undefined && input.totalValue !== null && input.totalValue !== ''
      ? Math.max(0, roundMoney(input.totalValue))
      : computedTotal;

  return {
    id: input.id || generateId('sale'),
    code: (input.code || getNextSequentialCode(existingSales, 'V', 4)).trim(),
    contactId: input.contactId || null,
    clientName: (input.clientName || '').trim(),
    productId: input.productId || null,
    productName: (input.productName || '').trim(),
    saleDate: isValidLocalDate(input.saleDate) ? input.saleDate : getLocalDateString(),
    quantity,
    listPrice,
    discount,
    surcharge,
    totalValue,
    channel: (input.channel || '').trim(),
    status: SALE_STATUSES.includes(input.status) ? input.status : 'Fechada',
    expectedDeliveryDate: isValidLocalDate(input.expectedDeliveryDate)
      ? input.expectedDeliveryDate
      : '',
    deliveredAt: isValidLocalDate(input.deliveredAt) ? input.deliveredAt : '',
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function createReceivableRecord(input, nowIso = new Date().toISOString()) {
  return {
    id: input.id || generateId('rec'),
    saleId: input.saleId || null,
    recurrenceId: input.recurrenceId || null,
    competenceMonth: input.competenceMonth || '',
    installmentLabel: (input.installmentLabel || 'Integral').trim(),
    dueDate: isValidLocalDate(input.dueDate) ? input.dueDate : getLocalDateString(),
    expectedAmount: Math.max(0, roundMoney(input.expectedAmount)),
    receivedDate: isValidLocalDate(input.receivedDate) ? input.receivedDate : '',
    receivedAmount: Math.max(0, roundMoney(input.receivedAmount || 0)),
    cardFee: Math.max(0, roundMoney(input.cardFee || 0)),
    paymentMethod: (input.paymentMethod || 'PIX').trim(),
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function createRecurrenceRecord(input, nowIso = new Date().toISOString()) {
  const billingDayRaw = Number(input.billingDay);
  const billingDay = Number.isFinite(billingDayRaw)
    ? Math.max(1, Math.min(31, Math.round(billingDayRaw)))
    : 10;
  return {
    id: input.id || generateId('recurr'),
    contactId: input.contactId || null,
    clientName: (input.clientName || '').trim(),
    productId: input.productId || null,
    productName: (input.productName || '').trim(),
    monthlyValue: Math.max(0, roundMoney(input.monthlyValue)),
    billingDay,
    paymentMethod: (input.paymentMethod || 'PIX').trim(),
    startsOn: isValidLocalDate(input.startsOn) ? input.startsOn : getLocalDateString(),
    endsOn: isValidLocalDate(input.endsOn) ? input.endsOn : '',
    status: RECURRENCE_STATUSES.includes(input.status) ? input.status : 'Ativa',
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

export function buildRecurrenceReceivableForMonth(
  recurrence,
  monthKey,
  nowIso = new Date().toISOString()
) {
  const { year, month, daysInMonth } = getMonthDateRange(monthKey);
  const clampedDay = Math.min(Math.max(1, Number(recurrence.billingDay) || 10), daysInMonth);
  const dueDate = `${year}-${String(month).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
  const labelMonth = `${String(month).padStart(2, '0')}/${year}`;

  return createReceivableRecord(
    {
      saleId: null,
      recurrenceId: recurrence.id,
      competenceMonth: monthKey,
      installmentLabel: `Mensalidade ${labelMonth}`,
      dueDate,
      expectedAmount: recurrence.monthlyValue,
      receivedDate: '',
      receivedAmount: 0,
      cardFee: 0,
      paymentMethod: recurrence.paymentMethod || 'PIX',
      notes: '',
    },
    nowIso
  );
}

export function getMissingRecurrenceReceivablesForMonth(
  recurrences = [],
  receivables = [],
  monthKey,
  nowIso = new Date().toISOString()
) {
  const { start, end } = getMonthDateRange(monthKey);
  const existingKeys = new Set(
    receivables
      .filter((r) => r.recurrenceId)
      .map((r) => `${r.recurrenceId}::${r.competenceMonth || getMonthKey(r.dueDate)}`)
  );

  const missing = [];
  for (const rec of recurrences) {
    if (rec.status !== 'Ativa') continue;
    if (rec.startsOn && rec.startsOn > end) continue;
    if (rec.endsOn && rec.endsOn < start) continue;
    const key = `${rec.id}::${monthKey}`;
    if (existingKeys.has(key)) continue;
    missing.push(buildRecurrenceReceivableForMonth(rec, monthKey, nowIso));
  }
  return missing;
}

export function computeActiveMrrSummary(recurrences = []) {
  const active = recurrences.filter((r) => r.status === 'Ativa');
  const monthlyAmount = roundMoney(
    active.reduce((acc, r) => acc + roundMoney(r.monthlyValue), 0)
  );
  return {
    activeCount: active.length,
    monthlyAmount,
  };
}

export function createExpenseRecord(input, nowIso = new Date().toISOString()) {
  const expenseType = EXPENSE_TYPES.includes(input.expenseType)
    ? input.expenseType
    : 'Operacional fixa';
  return {
    id: input.id || generateId('exp'),
    expenseDate: isValidLocalDate(input.expenseDate) ? input.expenseDate : getLocalDateString(),
    dueDate: isValidLocalDate(input.dueDate) ? input.dueDate : '',
    category: (input.category || 'Outros').trim(),
    description: (input.description || '').trim(),
    expenseType,
    saleId: expenseType === 'Custo direto' ? input.saleId || null : input.saleId || null,
    amount: Math.max(0, roundMoney(input.amount)),
    paidDate: isValidLocalDate(input.paidDate) ? input.paidDate : '',
    paidAmount: Math.max(0, roundMoney(input.paidAmount || 0)),
    notes: (input.notes || '').trim(),
    createdAt: input.createdAt || nowIso,
    updatedAt: input.updatedAt || nowIso,
  };
}

/**
 * Retorna o preço vigente de um produto em uma data YYYY-MM-DD.
 * Se houver mais de um registro compatível, prioriza o de início mais recente.
 */
export function getEffectiveProductPrice(productPrices = [], productId, referenceYmd = getLocalDateString()) {
  if (!productId || !isValidLocalDate(referenceYmd)) return null;
  const matches = productPrices
    .filter((p) => {
      if (p.productId !== productId) return false;
      if (p.startsOn && referenceYmd < p.startsOn) return false;
      if (p.endsOn && referenceYmd > p.endsOn) return false;
      return true;
    })
    .sort((a, b) => String(b.startsOn || '').localeCompare(String(a.startsOn || '')));

  return matches[0] || null;
}

/**
 * Retorna o preço vigente de um produto em um mês YYYY-MM.
 * Considera qualquer vigência que sobreponha o mês (ex.: preço cadastrado no dia 14 vale para o mês),
 * priorizando a vigência de início mais recente dentro do mês.
 */
export function getEffectiveProductPriceForMonth(productPrices = [], productId, monthKey) {
  if (!productId || !monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) return null;
  const { start, end } = getMonthDateRange(monthKey);
  const matches = productPrices
    .filter((p) => {
      if (p.productId !== productId) return false;
      if (p.startsOn && p.startsOn > end) return false;
      if (p.endsOn && p.endsOn < start) return false;
      return true;
    })
    .sort((a, b) => String(b.startsOn || '').localeCompare(String(a.startsOn || '')));

  return matches[0] || null;
}

export function computeReceivableMetrics(receivable, todayYmd = getLocalDateString()) {
  const expected = roundMoney(receivable.expectedAmount);
  const received = roundMoney(receivable.receivedAmount);
  const cardFee = roundMoney(receivable.cardFee);
  const settled = roundMoney(received + cardFee);
  const balance = Math.max(roundMoney(expected - settled), 0);

  let status = 'Pendente';
  if (expected <= 0) {
    status = 'Pendente';
  } else if (settled >= expected && Boolean(receivable.receivedDate)) {
    status = 'Recebido';
  } else if (received > 0) {
    status = 'Parcial';
  } else if (receivable.dueDate && isValidLocalDate(receivable.dueDate) && todayYmd > receivable.dueDate) {
    status = 'Vencido';
  }

  const daysOverdue =
    status === 'Vencido' && receivable.dueDate
      ? Math.max(0, diffLocalDays(receivable.dueDate, todayYmd) || 0)
      : 0;

  return {
    status,
    balance,
    settled,
    daysOverdue,
  };
}

export function computeExpenseMetrics(expense, todayYmd = getLocalDateString()) {
  const amount = roundMoney(expense.amount);
  const paid = roundMoney(expense.paidAmount);
  const balance = Math.max(roundMoney(amount - paid), 0);

  let status = 'Pendente';
  if (amount <= 0) {
    status = 'Pendente';
  } else if (paid >= amount && Boolean(expense.paidDate)) {
    status = 'Pago';
  } else if (paid > 0) {
    status = 'Parcial';
  } else if (expense.dueDate && isValidLocalDate(expense.dueDate) && todayYmd > expense.dueDate) {
    status = 'Vencido';
  }

  const daysOverdue =
    status === 'Vencido' && expense.dueDate
      ? Math.max(0, diffLocalDays(expense.dueDate, todayYmd) || 0)
      : 0;

  return {
    status,
    balance,
    daysOverdue,
  };
}

export function computeSaleMetrics(sale, expenses = []) {
  const isRecognized = RECOGNIZED_SALE_STATUSES.includes(sale.status);
  const directCost = roundMoney(
    expenses
      .filter((e) => e.expenseType === 'Custo direto' && e.saleId === sale.id)
      .reduce((acc, e) => acc + roundMoney(e.amount), 0)
  );
  const recognizedRevenue = isRecognized ? roundMoney(sale.totalValue) : 0;
  const grossProfit = isRecognized ? roundMoney(recognizedRevenue - directCost) : 0;

  return {
    isRecognized,
    directCost,
    recognizedRevenue,
    grossProfit,
  };
}

export function getMonthProgress(monthKey, todayYmd = getLocalDateString()) {
  const { start, end, daysInMonth } = getMonthDateRange(monthKey);
  let daysElapsed = 0;
  if (todayYmd < start) {
    daysElapsed = 0;
  } else if (todayYmd > end) {
    daysElapsed = daysInMonth;
  } else {
    daysElapsed = (diffLocalDays(start, todayYmd) || 0) + 1;
  }
  const daysRemaining = Math.max(daysInMonth - daysElapsed, 0);
  const elapsedPct = daysInMonth > 0 ? daysElapsed / daysInMonth : 0;

  return {
    start,
    end,
    daysInMonth,
    daysElapsed,
    daysRemaining,
    elapsedPct,
  };
}

function isDateInRange(ymd, start, end) {
  return Boolean(ymd) && ymd >= start && ymd <= end;
}

export function getOverdueReceivablesSummary(receivables = [], sales = [], todayYmd = getLocalDateString()) {
  const salesMap = new Map(sales.map((s) => [s.id, s]));
  const items = [];
  let totalAmount = 0;

  for (const rec of receivables) {
    const sale = rec.saleId ? salesMap.get(rec.saleId) : null;
    if (sale && sale.status === 'Cancelada') continue;
    const metrics = computeReceivableMetrics(rec, todayYmd);
    if (metrics.status === 'Vencido') {
      totalAmount = roundMoney(totalAmount + metrics.balance);
      items.push({
        receivable: rec,
        sale,
        ...metrics,
      });
    }
  }

  items.sort((a, b) => b.daysOverdue - a.daysOverdue);
  return {
    count: items.length,
    totalAmount,
    items,
  };
}

export function computeMonthlyDashboard({
  monthKey,
  products = [],
  productPrices = [],
  goals = [],
  sales = [],
  receivables = [],
  expenses = [],
  recurrences = [],
  todayYmd = getLocalDateString(),
}) {
  const progress = getMonthProgress(monthKey, todayYmd);
  const { start, end } = progress;
  const salesMap = new Map(sales.map((s) => [s.id, s]));
  const recurrencesMap = new Map(recurrences.map((r) => [r.id, r]));

  // Metas do mês
  const monthGoals = goals.filter((g) => g.monthKey === monthKey);
  let salesGoal = 0;
  let revenueGoal = 0;
  const goalByProductId = new Map();

  for (const g of monthGoals) {
    const qty = Number(g.targetQuantity) || 0;
    const priceRecord = getEffectiveProductPriceForMonth(productPrices, g.productId, monthKey);
    const refPrice = priceRecord ? roundMoney(priceRecord.listPrice) : 0;
    const rev = roundMoney(qty * refPrice);
    salesGoal += qty;
    revenueGoal = roundMoney(revenueGoal + rev);
    goalByProductId.set(g.productId, {
      quantity: (goalByProductId.get(g.productId)?.quantity || 0) + qty,
      revenue: roundMoney((goalByProductId.get(g.productId)?.revenue || 0) + rev),
    });
  }

  // Vendas reconhecidas no mês
  const monthSales = sales.filter((s) => isDateInRange(s.saleDate, start, end));
  let salesCount = 0;
  let salesRowsRecognized = 0;
  let revenueSold = 0;
  let directCosts = 0;
  const realizedByProductId = new Map();

  for (const s of monthSales) {
    const m = computeSaleMetrics(s, expenses);
    if (!m.isRecognized) continue;
    salesRowsRecognized += 1;
    salesCount += Number(s.quantity) || 1;
    revenueSold = roundMoney(revenueSold + m.recognizedRevenue);
    directCosts = roundMoney(directCosts + m.directCost);

    if (s.productId) {
      const prev = realizedByProductId.get(s.productId) || { quantity: 0, revenue: 0 };
      realizedByProductId.set(s.productId, {
        quantity: prev.quantity + (Number(s.quantity) || 1),
        revenue: roundMoney(prev.revenue + m.recognizedRevenue),
      });
    }
  }

  // Caixa, Cobrança e Receita Recorrente (mensalidades)
  let cashReceived = 0;
  let receivableOpenForMonthSales = 0;
  let cardFeesForMonthSales = 0;
  let receivablesRegisteredCount = 0;
  let recurringRevenue = 0;

  for (const rec of receivables) {
    const sale = rec.saleId ? salesMap.get(rec.saleId) : null;
    if (sale && sale.status === 'Cancelada') continue;
    const recMetrics = computeReceivableMetrics(rec, todayYmd);

    if (isDateInRange(rec.receivedDate, start, end)) {
      cashReceived = roundMoney(cashReceived + roundMoney(rec.receivedAmount));
    }

    const isRecurringInstallment = Boolean(rec.recurrenceId && !rec.saleId);
    const refMonthMatches = isRecurringInstallment
      ? (rec.competenceMonth || getMonthKey(rec.dueDate)) === monthKey
      : isDateInRange(sale?.saleDate || rec.dueDate, start, end);

    if (refMonthMatches) {
      receivableOpenForMonthSales = roundMoney(receivableOpenForMonthSales + recMetrics.balance);
      cardFeesForMonthSales = roundMoney(cardFeesForMonthSales + roundMoney(rec.cardFee));
      receivablesRegisteredCount += 1;

      if (isRecurringInstallment) {
        const expected = roundMoney(rec.expectedAmount);
        recurringRevenue = roundMoney(recurringRevenue + expected);
        const linkedRec = recurrencesMap.get(rec.recurrenceId);
        if (linkedRec?.productId) {
          const prev = realizedByProductId.get(linkedRec.productId) || { quantity: 0, revenue: 0 };
          realizedByProductId.set(linkedRec.productId, {
            quantity: prev.quantity,
            revenue: roundMoney(prev.revenue + expected),
          });
        }
      }
    }
  }

  const oneTimeRevenue = revenueSold;
  const totalRevenueSold = roundMoney(oneTimeRevenue + recurringRevenue);
  const mrr = computeActiveMrrSummary(recurrences);

  // Despesas operacionais (competência no mês) e despesas pagas (caixa no mês)
  let operationalExpensesLaunched = 0;
  let expensesPaidInMonth = 0;

  for (const exp of expenses) {
    if (exp.expenseType !== 'Custo direto' && isDateInRange(exp.expenseDate, start, end)) {
      operationalExpensesLaunched = roundMoney(operationalExpensesLaunched + roundMoney(exp.amount));
    }
    if (isDateInRange(exp.paidDate, start, end)) {
      expensesPaidInMonth = roundMoney(expensesPaidInMonth + roundMoney(exp.paidAmount));
    }
  }

  const grossProfit = roundMoney(totalRevenueSold - directCosts);
  const estimatedResult = roundMoney(grossProfit - operationalExpensesLaunched - cardFeesForMonthSales);
  const cashResult = roundMoney(cashReceived - expensesPaidInMonth);
  const averageTicket = salesRowsRecognized > 0 ? roundMoney(oneTimeRevenue / salesRowsRecognized) : 0;

  const salesRemaining = Math.max(salesGoal - salesCount, 0);
  const revenueRemaining = Math.max(roundMoney(revenueGoal - totalRevenueSold), 0);
  const salesGoalPct = salesGoal > 0 ? salesCount / salesGoal : null;
  const revenueGoalPct = revenueGoal > 0 ? totalRevenueSold / revenueGoal : null;

  // Ritmo do mês
  const salesPerDayNeeded =
    salesRemaining === 0
      ? 0
      : progress.daysRemaining > 0
        ? salesRemaining / progress.daysRemaining
        : salesRemaining;

  let paceStatus = 'Sem meta';
  if (salesGoal > 0) {
    if (salesCount >= salesGoal) {
      paceStatus = 'Meta atingida';
    } else if (salesGoalPct !== null && salesGoalPct >= progress.elapsedPct) {
      paceStatus = 'No ritmo';
    } else {
      paceStatus = 'Abaixo do ritmo';
    }
  }

  const overdue = getOverdueReceivablesSummary(receivables, sales, todayYmd);

  // Quebra por produto (todos produtos ativos + qualquer produto com meta ou venda no mês)
  const productRows = products
    .filter((p) => p.active || goalByProductId.has(p.id) || realizedByProductId.has(p.id))
    .map((p) => {
      const g = goalByProductId.get(p.id) || { quantity: 0, revenue: 0 };
      const r = realizedByProductId.get(p.id) || { quantity: 0, revenue: 0 };
      return {
        productId: p.id,
        productName: p.name,
        goalQty: g.quantity,
        goalRevenue: g.revenue,
        realizedQty: r.quantity,
        realizedRevenue: r.revenue,
      };
    });

  return {
    monthKey,
    periodMode: 'month',
    periodLabel: formatMonthLabel(monthKey),
    progress,
    sales: {
      goal: salesGoal,
      realized: salesCount,
      remaining: salesRemaining,
      pct: salesGoalPct,
    },
    revenue: {
      goal: revenueGoal,
      sold: totalRevenueSold,
      oneTime: oneTimeRevenue,
      recurring: recurringRevenue,
      remaining: revenueRemaining,
      pct: revenueGoalPct,
    },
    mrr,
    cash: {
      received: cashReceived,
      openReceivable: receivableOpenForMonthSales,
      expensesPaid: expensesPaidInMonth,
      cashResult,
    },
    result: {
      directCosts,
      grossProfit,
      operationalExpenses: operationalExpensesLaunched,
      cardFees: cardFeesForMonthSales,
      estimatedResult,
      averageTicket,
    },
    pace: {
      daysElapsed: progress.daysElapsed,
      daysRemaining: progress.daysRemaining,
      salesPerDayNeeded,
      status: paceStatus,
    },
    billing: {
      overdueCount: overdue.count,
      overdueAmount: overdue.totalAmount,
      registeredCount: receivablesRegisteredCount,
    },
    byProduct: productRows,
  };
}

/**
 * Calcula o Painel para um único mês ('month'), últimos 12 meses ('last_12m') ou todo o período ('all').
 */
export function computePeriodDashboard({
  periodMode = 'all',
  monthKey,
  products = [],
  productPrices = [],
  goals = [],
  sales = [],
  receivables = [],
  expenses = [],
  recurrences = [],
  todayYmd = getLocalDateString(),
}) {
  if (periodMode === 'month') {
    return computeMonthlyDashboard({
      monthKey,
      products,
      productPrices,
      goals,
      sales,
      receivables,
      expenses,
      recurrences,
      todayYmd,
    });
  }

  let start = null;
  let end = null;
  let startMonthKey = null;
  let endMonthKey = null;
  let periodLabel = 'Todo o período';

  if (periodMode === 'last_12m') {
    endMonthKey = getMonthKey(todayYmd);
    let cursor = endMonthKey;
    for (let i = 0; i < 11; i++) {
      cursor = getPreviousMonthKey(cursor);
    }
    startMonthKey = cursor;
    start = getMonthDateRange(startMonthKey).start;
    end = getMonthDateRange(endMonthKey).end;
    periodLabel = 'Últimos 12 meses';
  }

  const inPeriodDate = (ymd) => {
    if (!ymd) return false;
    if (!start || !end) return true;
    return ymd >= start && ymd <= end;
  };
  const inPeriodMonth = (mk) => {
    if (!mk) return false;
    if (!startMonthKey || !endMonthKey) return true;
    return mk >= startMonthKey && mk <= endMonthKey;
  };

  const salesMap = new Map(sales.map((s) => [s.id, s]));
  const recurrencesMap = new Map(recurrences.map((r) => [r.id, r]));

  // Metas no período
  let salesGoal = 0;
  let revenueGoal = 0;
  const goalByProductId = new Map();

  for (const g of goals) {
    if (!inPeriodMonth(g.monthKey)) continue;
    const qty = Number(g.targetQuantity) || 0;
    const priceRecord = getEffectiveProductPriceForMonth(productPrices, g.productId, g.monthKey);
    const refPrice = priceRecord ? roundMoney(priceRecord.listPrice) : 0;
    const rev = roundMoney(qty * refPrice);
    salesGoal += qty;
    revenueGoal = roundMoney(revenueGoal + rev);
    goalByProductId.set(g.productId, {
      quantity: (goalByProductId.get(g.productId)?.quantity || 0) + qty,
      revenue: roundMoney((goalByProductId.get(g.productId)?.revenue || 0) + rev),
    });
  }

  // Vendas reconhecidas no período
  let salesCount = 0;
  let salesRowsRecognized = 0;
  let revenueSold = 0;
  let directCosts = 0;
  const realizedByProductId = new Map();

  for (const s of sales) {
    if (!inPeriodDate(s.saleDate)) continue;
    const m = computeSaleMetrics(s, expenses);
    if (!m.isRecognized) continue;
    salesRowsRecognized += 1;
    salesCount += Number(s.quantity) || 1;
    revenueSold = roundMoney(revenueSold + m.recognizedRevenue);
    directCosts = roundMoney(directCosts + m.directCost);

    if (s.productId) {
      const prev = realizedByProductId.get(s.productId) || { quantity: 0, revenue: 0 };
      realizedByProductId.set(s.productId, {
        quantity: prev.quantity + (Number(s.quantity) || 1),
        revenue: roundMoney(prev.revenue + m.recognizedRevenue),
      });
    }
  }

  // Caixa, Cobrança e Receita Recorrente no período
  let cashReceived = 0;
  let openReceivable = 0;
  let cardFees = 0;
  let receivablesRegisteredCount = 0;
  let recurringRevenue = 0;

  for (const rec of receivables) {
    const sale = rec.saleId ? salesMap.get(rec.saleId) : null;
    if (sale && sale.status === 'Cancelada') continue;
    const recMetrics = computeReceivableMetrics(rec, todayYmd);

    if (inPeriodDate(rec.receivedDate)) {
      cashReceived = roundMoney(cashReceived + roundMoney(rec.receivedAmount));
    }

    const isRecurringInstallment = Boolean(rec.recurrenceId && !rec.saleId);
    const inPeriodRef = isRecurringInstallment
      ? inPeriodMonth(rec.competenceMonth || getMonthKey(rec.dueDate))
      : inPeriodDate(sale?.saleDate || rec.dueDate);

    if (inPeriodRef) {
      openReceivable = roundMoney(openReceivable + recMetrics.balance);
      cardFees = roundMoney(cardFees + roundMoney(rec.cardFee));
      receivablesRegisteredCount += 1;

      if (isRecurringInstallment) {
        const expected = roundMoney(rec.expectedAmount);
        recurringRevenue = roundMoney(recurringRevenue + expected);
        const linkedRec = recurrencesMap.get(rec.recurrenceId);
        if (linkedRec?.productId) {
          const prev = realizedByProductId.get(linkedRec.productId) || { quantity: 0, revenue: 0 };
          realizedByProductId.set(linkedRec.productId, {
            quantity: prev.quantity,
            revenue: roundMoney(prev.revenue + expected),
          });
        }
      }
    }
  }

  const oneTimeRevenue = revenueSold;
  const totalRevenueSold = roundMoney(oneTimeRevenue + recurringRevenue);
  const mrr = computeActiveMrrSummary(recurrences);

  // Despesas no período
  let operationalExpenses = 0;
  let expensesPaid = 0;

  for (const exp of expenses) {
    if (exp.expenseType !== 'Custo direto' && inPeriodDate(exp.expenseDate)) {
      operationalExpenses = roundMoney(operationalExpenses + roundMoney(exp.amount));
    }
    if (inPeriodDate(exp.paidDate)) {
      expensesPaid = roundMoney(expensesPaid + roundMoney(exp.paidAmount));
    }
  }

  const grossProfit = roundMoney(totalRevenueSold - directCosts);
  const estimatedResult = roundMoney(grossProfit - operationalExpenses - cardFees);
  const cashResult = roundMoney(cashReceived - expensesPaid);
  const averageTicket = salesRowsRecognized > 0 ? roundMoney(oneTimeRevenue / salesRowsRecognized) : 0;

  const salesRemaining = Math.max(salesGoal - salesCount, 0);
  const revenueRemaining = Math.max(roundMoney(revenueGoal - totalRevenueSold), 0);
  const salesGoalPct = salesGoal > 0 ? salesCount / salesGoal : null;
  const revenueGoalPct = revenueGoal > 0 ? totalRevenueSold / revenueGoal : null;
  const overdue = getOverdueReceivablesSummary(receivables, sales, todayYmd);

  const productRows = products
    .filter((p) => p.active || goalByProductId.has(p.id) || realizedByProductId.has(p.id))
    .map((p) => {
      const g = goalByProductId.get(p.id) || { quantity: 0, revenue: 0 };
      const r = realizedByProductId.get(p.id) || { quantity: 0, revenue: 0 };
      return {
        productId: p.id,
        productName: p.name,
        goalQty: g.quantity,
        goalRevenue: g.revenue,
        realizedQty: r.quantity,
        realizedRevenue: r.revenue,
      };
    });

  return {
    monthKey,
    periodMode,
    periodLabel,
    progress: null,
    sales: {
      goal: salesGoal,
      realized: salesCount,
      remaining: salesRemaining,
      pct: salesGoalPct,
    },
    revenue: {
      goal: revenueGoal,
      sold: totalRevenueSold,
      oneTime: oneTimeRevenue,
      recurring: recurringRevenue,
      remaining: revenueRemaining,
      pct: revenueGoalPct,
    },
    mrr,
    cash: {
      received: cashReceived,
      openReceivable,
      expensesPaid,
      cashResult,
    },
    result: {
      directCosts,
      grossProfit,
      operationalExpenses,
      cardFees,
      estimatedResult,
      averageTicket,
    },
    pace: null,
    billing: {
      overdueCount: overdue.count,
      overdueAmount: overdue.totalAmount,
      registeredCount: receivablesRegisteredCount,
    },
    byProduct: productRows,
  };
}

export function computeAnnualSummary({
  year,
  products = [],
  productPrices = [],
  goals = [],
  sales = [],
  receivables = [],
  expenses = [],
  recurrences = [],
  todayYmd = getLocalDateString(),
}) {
  const months = [];
  const totals = {
    salesGoal: 0,
    salesRealized: 0,
    revenueGoal: 0,
    revenueSold: 0,
    cashReceived: 0,
    directCosts: 0,
    operationalExpenses: 0,
    estimatedResult: 0,
    expensesPaid: 0,
    cashResult: 0,
    salesRowsRecognized: 0,
  };

  for (let m = 1; m <= 12; m++) {
    const monthKey = `${year}-${String(m).padStart(2, '0')}`;
    const dash = computeMonthlyDashboard({
      monthKey,
      products,
      productPrices,
      goals,
      sales,
      receivables,
      expenses,
      recurrences,
      todayYmd,
    });

    const { start, end } = getMonthDateRange(monthKey);
    const recognizedRowsInMonth = sales.filter(
      (s) => isDateInRange(s.saleDate, start, end) && RECOGNIZED_SALE_STATUSES.includes(s.status)
    ).length;

    months.push({
      monthKey,
      label: formatMonthShort(m),
      salesGoal: dash.sales.goal,
      salesRealized: dash.sales.realized,
      revenueGoal: dash.revenue.goal,
      revenueSold: dash.revenue.sold,
      cashReceived: dash.cash.received,
      directCosts: dash.result.directCosts,
      operationalExpenses: dash.result.operationalExpenses,
      estimatedResult: dash.result.estimatedResult,
      expensesPaid: dash.cash.expensesPaid,
      cashResult: dash.cash.cashResult,
      averageTicket: dash.result.averageTicket,
    });

    totals.salesGoal += dash.sales.goal;
    totals.salesRealized += dash.sales.realized;
    totals.revenueGoal = roundMoney(totals.revenueGoal + dash.revenue.goal);
    totals.revenueSold = roundMoney(totals.revenueSold + dash.revenue.sold);
    totals.cashReceived = roundMoney(totals.cashReceived + dash.cash.received);
    totals.directCosts = roundMoney(totals.directCosts + dash.result.directCosts);
    totals.operationalExpenses = roundMoney(totals.operationalExpenses + dash.result.operationalExpenses);
    totals.estimatedResult = roundMoney(totals.estimatedResult + dash.result.estimatedResult);
    totals.expensesPaid = roundMoney(totals.expensesPaid + dash.cash.expensesPaid);
    totals.cashResult = roundMoney(totals.cashResult + dash.cash.cashResult);
    totals.salesRowsRecognized += recognizedRowsInMonth;
  }

  totals.averageTicket =
    totals.salesRowsRecognized > 0
      ? roundMoney(totals.revenueSold / totals.salesRowsRecognized)
      : 0;

  return { year, months, totals };
}

/**
 * Gera parcelas padrão para uma venda (100% à vista ou 50% + 50%) sem perda de centavos.
 */
export function buildInstallmentsForSale({
  sale,
  mode = 'integral',
  firstDueDate,
  secondDueDate,
  paymentMethod = 'PIX',
  markFirstPaid = false,
  firstReceivedAmount = null,
  firstCardFee = 0,
  nowIso = new Date().toISOString(),
}) {
  const total = roundMoney(sale.totalValue);
  const due1 = isValidLocalDate(firstDueDate) ? firstDueDate : sale.saleDate;

  if (mode === 'split_50_50') {
    const part1 = roundMoney(total / 2);
    const part2 = roundMoney(total - part1);
    const due2 = isValidLocalDate(secondDueDate)
      ? secondDueDate
      : sale.expectedDeliveryDate || addLocalDays(due1, 15);

    const paid1 = markFirstPaid
      ? firstReceivedAmount !== null && firstReceivedAmount !== undefined
        ? roundMoney(firstReceivedAmount)
        : Math.max(0, roundMoney(part1 - roundMoney(firstCardFee)))
      : 0;

    return [
      createReceivableRecord(
        {
          saleId: sale.id,
          installmentLabel: 'Entrada 50%',
          dueDate: due1,
          expectedAmount: part1,
          receivedDate: markFirstPaid ? due1 : '',
          receivedAmount: paid1,
          cardFee: markFirstPaid ? roundMoney(firstCardFee) : 0,
          paymentMethod,
        },
        nowIso
      ),
      createReceivableRecord(
        {
          saleId: sale.id,
          installmentLabel: 'Entrega 50%',
          dueDate: due2,
          expectedAmount: part2,
          receivedDate: '',
          receivedAmount: 0,
          cardFee: 0,
          paymentMethod,
        },
        nowIso
      ),
    ];
  }

  if (mode === 'none') {
    return [];
  }

  const paid = markFirstPaid
    ? firstReceivedAmount !== null && firstReceivedAmount !== undefined
      ? roundMoney(firstReceivedAmount)
      : Math.max(0, roundMoney(total - roundMoney(firstCardFee)))
    : 0;

  return [
    createReceivableRecord(
      {
        saleId: sale.id,
        installmentLabel: 'Integral',
        dueDate: due1,
        expectedAmount: total,
        receivedDate: markFirstPaid ? due1 : '',
        receivedAmount: paid,
        cardFee: markFirstPaid ? roundMoney(firstCardFee) : 0,
        paymentMethod,
      },
      nowIso
    ),
  ];
}
