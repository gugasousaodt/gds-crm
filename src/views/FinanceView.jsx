import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  computeActiveMrrSummary,
  computeAnnualSummary,
  computeExpenseMetrics,
  computeMonthlyDashboard,
  computePeriodDashboard,
  computeReceivableMetrics,
  computeSaleMetrics,
  createMonthlyGoalRecord,
  formatMonthLabel,
  getEffectiveProductPrice,
  getEffectiveProductPriceForMonth,
  getMissingRecurrenceReceivablesForMonth,
  getMonthKey,
  getNextMonthKey,
  getPreviousMonthKey,
  roundMoney,
} from '../domain/finance.js';
import { formatLocalDateShort, getLocalDateString } from '../domain/dates.js';
import { formatBRL } from '../domain/formatters.js';
import { useCrm } from '../context/CrmContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import {
  ExpenseModal,
  GoalModal,
  ProductModal,
  ReceivableModal,
  RecurrenceModal,
  SaleModal,
} from '../components/modals/FinanceModals.jsx';

const SUB_TABS = [
  { id: 'painel', label: 'Painel' },
  { id: 'recebimentos', label: 'Vendas e Recebimentos' },
  { id: 'recorrencias', label: 'Recorrências' },
  { id: 'despesas', label: 'Despesas' },
  { id: 'metas', label: 'Metas e Serviços' },
];

function StatusPill({ status }) {
  const styles = {
    Recebido: 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    Pago: 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    Ativa: 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    Entregue: 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    Concluída: 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    'No ritmo': 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    'Meta atingida': 'bg-[#E8F4ED] text-[#1D6A40] border-[#C5E3D1]',
    Parcial: 'bg-[#FDF4E3] text-[#8F5B00] border-[#F0D9A8]',
    Pausada: 'bg-[#FDF4E3] text-[#8F5B00] border-[#F0D9A8]',
    Pendente: 'bg-brand-ivory text-brand-graphite border-brand-stone',
    Encerrada: 'bg-[#F2EFEA] text-brand-muted border-brand-stone',
    Fechada: 'bg-brand-ivory text-brand-black border-brand-stone',
    'Entrada recebida': 'bg-brand-ivory text-brand-black border-brand-stone',
    'Em produção': 'bg-[#FDF4E3] text-[#8F5B00] border-[#F0D9A8]',
    Vencido: 'bg-[#FCECEB] text-status-error border-[#E6B8B4]',
    'Abaixo do ritmo': 'bg-[#FCECEB] text-status-error border-[#E6B8B4]',
    Cancelada: 'bg-[#F2EFEA] text-brand-muted border-brand-stone line-through',
    'Sem meta': 'bg-brand-ivory text-brand-muted border-brand-stone',
  };
  return (
    <span
      className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
        styles[status] || 'bg-brand-ivory text-brand-graphite border-brand-stone'
      }`}
    >
      {status}
    </span>
  );
}

function formatRatioPct(ratio) {
  if (ratio === null || ratio === undefined || !Number.isFinite(ratio)) return '-';
  return `${(ratio * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function FinanceView() {
  const {
    contacts,
    finance,
    financeSubTab,
    setFinanceSubTab,
    saveProduct,
    deleteProduct,
    saveProductPrice,
    deleteProductPrice,
    saveMonthlyGoal,
    saveMonthlyGoalsBatch,
    deleteMonthlyGoal,
    saveSaleWithReceivables,
    saveSale,
    deleteSale,
    saveReceivable,
    deleteReceivable,
    saveExpense,
    deleteExpense,
    saveRecurrence,
    deleteRecurrence,
    saveReceivablesBatch,
    showToast,
  } = useCrm();

  const today = getLocalDateString();
  const [monthKey, setMonthKey] = useState(() => getMonthKey(today));
  const [panelMode, setPanelMode] = useState('all'); // 'all' | 'last_12m' | 'month' | 'anual'
  const [salesScope, setSalesScope] = useState('all'); // 'all' | 'month'
  const [recFilter, setRecFilter] = useState('all'); // 'all' | 'open' | 'overdue' | 'paid'
  const [listSort, setListSort] = useState('date_desc'); // 'date_desc' | 'date_asc' | 'code_asc' | 'code_desc'
  const [expScope, setExpScope] = useState('all'); // 'all' | 'month'

  // Modais
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [editingSale, setEditingSale] = useState(null);
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [editingRec, setEditingRec] = useState(null);
  const [expModalOpen, setExpModalOpen] = useState(false);
  const [editingExp, setEditingExp] = useState(null);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState(null);
  const [recurrenceModalOpen, setRecurrenceModalOpen] = useState(false);
  const [editingRecurrence, setEditingRecurrence] = useState(null);

  const selectedYear = Number(monthKey.slice(0, 4));
  const salesMap = useMemo(() => new Map(finance.sales.map((s) => [s.id, s])), [finance.sales]);
  const recurrencesMap = useMemo(
    () => new Map((finance.recurrences || []).map((r) => [r.id, r])),
    [finance.recurrences]
  );
  const productsMap = useMemo(
    () => new Map(finance.products.map((p) => [p.id, p])),
    [finance.products]
  );

  const mrrSummary = useMemo(
    () => computeActiveMrrSummary(finance.recurrences || []),
    [finance.recurrences]
  );

  const missingRecurrenceReceivables = useMemo(
    () =>
      getMissingRecurrenceReceivablesForMonth(
        finance.recurrences || [],
        finance.receivables,
        monthKey
      ),
    [finance.recurrences, finance.receivables, monthKey]
  );

  const monthlyDashboard = useMemo(
    () =>
      computeMonthlyDashboard({
        monthKey,
        products: finance.products,
        productPrices: finance.productPrices,
        goals: finance.monthlyGoals,
        sales: finance.sales,
        receivables: finance.receivables,
        expenses: finance.expenses,
        recurrences: finance.recurrences || [],
        todayYmd: today,
      }),
    [monthKey, finance, today]
  );

  const dashboard = useMemo(
    () =>
      computePeriodDashboard({
        periodMode: panelMode === 'anual' ? 'month' : panelMode,
        monthKey,
        products: finance.products,
        productPrices: finance.productPrices,
        goals: finance.monthlyGoals,
        sales: finance.sales,
        receivables: finance.receivables,
        expenses: finance.expenses,
        recurrences: finance.recurrences || [],
        todayYmd: today,
      }),
    [panelMode, monthKey, finance, today]
  );

  const annual = useMemo(
    () =>
      computeAnnualSummary({
        year: selectedYear,
        products: finance.products,
        productPrices: finance.productPrices,
        goals: finance.monthlyGoals,
        sales: finance.sales,
        receivables: finance.receivables,
        expenses: finance.expenses,
        recurrences: finance.recurrences || [],
        todayYmd: today,
      }),
    [selectedYear, finance, today]
  );

  const compareCode = (aCode, bCode) =>
    String(aCode || '').localeCompare(String(bCode || ''), 'pt-BR', { numeric: true });

  const filteredSales = useMemo(() => {
    const list =
      salesScope === 'month'
        ? finance.sales.filter((s) => getMonthKey(s.saleDate) === monthKey)
        : finance.sales;
    return [...list].sort((a, b) => {
      if (listSort === 'code_asc') {
        return compareCode(a.code, b.code) || String(a.saleDate).localeCompare(String(b.saleDate));
      }
      if (listSort === 'code_desc') {
        return compareCode(b.code, a.code) || String(b.saleDate).localeCompare(String(a.saleDate));
      }
      if (listSort === 'date_asc') {
        return String(a.saleDate).localeCompare(String(b.saleDate)) || compareCode(a.code, b.code);
      }
      return String(b.saleDate).localeCompare(String(a.saleDate)) || compareCode(b.code, a.code);
    });
  }, [finance.sales, salesScope, monthKey, listSort]);

  const filteredReceivables = useMemo(() => {
    return finance.receivables
      .map((rec) => ({
        rec,
        sale: rec.saleId ? salesMap.get(rec.saleId) : null,
        recurrence: rec.recurrenceId ? recurrencesMap.get(rec.recurrenceId) : null,
        metrics: computeReceivableMetrics(rec, today),
      }))
      .filter(({ rec, sale, metrics }) => {
        if (sale && sale.status === 'Cancelada') return false;
        if (salesScope === 'month') {
          const refDate = sale?.saleDate || rec.dueDate;
          const matchesMonth =
            getMonthKey(refDate) === monthKey ||
            (rec.receivedDate && getMonthKey(rec.receivedDate) === monthKey);
          if (!matchesMonth) return false;
        }
        if (recFilter === 'overdue') return metrics.status === 'Vencido';
        if (recFilter === 'open') return metrics.status !== 'Recebido';
        if (recFilter === 'paid') return metrics.status === 'Recebido';
        return true;
      })
      .sort((a, b) => {
        const aCode = a.sale?.code || '';
        const bCode = b.sale?.code || '';
        const aDate = a.rec.dueDate || '';
        const bDate = b.rec.dueDate || '';
        if (listSort === 'code_asc') {
          return compareCode(aCode, bCode) || aDate.localeCompare(bDate);
        }
        if (listSort === 'code_desc') {
          return compareCode(bCode, aCode) || bDate.localeCompare(aDate);
        }
        if (listSort === 'date_asc') {
          return aDate.localeCompare(bDate) || compareCode(aCode, bCode);
        }
        return bDate.localeCompare(aDate) || compareCode(bCode, aCode);
      });
  }, [finance.receivables, salesMap, today, recFilter, salesScope, monthKey, listSort]);

  const filteredExpenses = useMemo(() => {
    const list =
      expScope === 'month'
        ? finance.expenses.filter(
            (e) =>
              getMonthKey(e.expenseDate) === monthKey ||
              (e.paidDate && getMonthKey(e.paidDate) === monthKey)
          )
        : finance.expenses;
    return [...list]
      .map((exp) => ({ exp, metrics: computeExpenseMetrics(exp, today) }))
      .sort((a, b) => String(b.exp.expenseDate).localeCompare(String(a.exp.expenseDate)));
  }, [finance.expenses, expScope, monthKey, today]);

  const monthGoals = useMemo(
    () => finance.monthlyGoals.filter((g) => g.monthKey === monthKey),
    [finance.monthlyGoals, monthKey]
  );

  const handleCopyPreviousMonthGoals = async () => {
    const prevKey = getPreviousMonthKey(monthKey);
    const prevGoals = finance.monthlyGoals.filter((g) => g.monthKey === prevKey);
    if (prevGoals.length === 0) {
      showToast(`Não há metas cadastradas em ${formatMonthLabel(prevKey)}.`, 'default');
      return;
    }
    const existingProductIds = new Set(monthGoals.map((g) => g.productId));
    const toCreate = prevGoals
      .filter((g) => !existingProductIds.has(g.productId))
      .map((g) =>
        createMonthlyGoalRecord({
          monthKey,
          productId: g.productId,
          targetQuantity: g.targetQuantity,
          notes: g.notes,
        })
      );
    if (toCreate.length === 0) {
      showToast('Todas as metas do mês anterior já existem neste mês.', 'default');
      return;
    }
    await saveMonthlyGoalsBatch(toCreate);
  };

  const handleQuickPayExpense = async (exp) => {
    await saveExpense({
      ...exp,
      paidDate: today,
      paidAmount: exp.amount,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleQuickReceive = async (rec) => {
    const net = Math.max(0, roundMoney(rec.expectedAmount - (rec.cardFee || 0)));
    await saveReceivable({
      ...rec,
      receivedDate: today,
      receivedAmount: net,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleGenerateMonthRecurrences = async () => {
    if (missingRecurrenceReceivables.length === 0) {
      showToast(`Todas as mensalidades ativas de ${formatMonthLabel(monthKey)} já foram geradas.`);
      return;
    }
    await saveReceivablesBatch(
      missingRecurrenceReceivables,
      `${missingRecurrenceReceivables.length} ${
        missingRecurrenceReceivables.length === 1
          ? 'mensalidade gerada'
          : 'mensalidades geradas'
      } para ${formatMonthLabel(monthKey)}.`
    );
  };

  return (
    <div className="space-y-6">
      {finance.schemaMissing ? (
        <div className="rounded-[8px] border border-[#F0D9A8] bg-[#FDF4E3] p-4 text-[13px] text-[#7A4D00] flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="space-y-1">
            <div className="font-semibold">
              Tabelas financeiras ainda não aplicadas no banco Supabase
            </div>
            <p>
              Execute o arquivo <code className="font-mono text-[12px]">supabase/migrations/20261214_finance_module.sql</code> no
              SQL Editor do seu projeto Supabase e recarregue a página para salvar dados financeiros na nuvem.
            </p>
          </div>
        </div>
      ) : null}

      {/* Cabeçalho + Seletor de Período */}
      <header className="flex flex-col gap-4 border-b border-brand-stone pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Financeiro</h1>
          <p className="mt-1 text-[14px] text-brand-muted">
            Gestão comercial e financeira integrada às vendas e clientes do CRM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {financeSubTab === 'painel' ? (
            <select
              aria-label="Período do painel"
              value={panelMode}
              onChange={(e) => setPanelMode(e.target.value)}
              className="h-9 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] font-semibold text-brand-black focus:border-brand-accent focus:outline-none cursor-pointer"
            >
              <option value="all">Todo o período</option>
              <option value="last_12m">Últimos 12 meses</option>
              <option value="month">Por mês</option>
              <option value="anual">Resumo Anual</option>
            </select>
          ) : financeSubTab === 'recebimentos' ? (
            <select
              aria-label="Período de vendas e recebimentos"
              value={salesScope}
              onChange={(e) => setSalesScope(e.target.value)}
              className="h-9 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] font-semibold text-brand-black focus:border-brand-accent focus:outline-none cursor-pointer"
            >
              <option value="all">Todos os meses</option>
              <option value="month">Por mês</option>
            </select>
          ) : financeSubTab === 'despesas' ? (
            <select
              aria-label="Período de despesas"
              value={expScope}
              onChange={(e) => setExpScope(e.target.value)}
              className="h-9 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] font-semibold text-brand-black focus:border-brand-accent focus:outline-none cursor-pointer"
            >
              <option value="all">Todos os meses</option>
              <option value="month">Por mês</option>
            </select>
          ) : null}

          {financeSubTab === 'painel' && panelMode === 'anual' ? (
            <div className="inline-flex items-center rounded-[6px] border border-brand-stone bg-brand-white">
              <button
                type="button"
                onClick={() => setMonthKey(`${selectedYear - 1}-${monthKey.slice(5, 7)}`)}
                aria-label="Ano anterior"
                className="inline-flex h-9 w-9 items-center justify-center text-brand-graphite hover:bg-brand-ivory cursor-pointer rounded-l-[6px]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 px-3 text-[13px] font-semibold tabular-nums text-brand-black min-w-[84px] justify-center">
                <Calendar className="h-3.5 w-3.5 text-brand-muted" />
                {selectedYear}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey(`${selectedYear + 1}-${monthKey.slice(5, 7)}`)}
                aria-label="Próximo ano"
                className="inline-flex h-9 w-9 items-center justify-center text-brand-graphite hover:bg-brand-ivory cursor-pointer rounded-r-[6px]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (financeSubTab === 'painel' && panelMode === 'month') ||
            financeSubTab === 'metas' ||
            financeSubTab === 'recorrencias' ||
            (financeSubTab === 'recebimentos' && salesScope === 'month') ||
            (financeSubTab === 'despesas' && expScope === 'month') ? (
            <div className="inline-flex items-center rounded-[6px] border border-brand-stone bg-brand-white">
              <button
                type="button"
                onClick={() => setMonthKey(getPreviousMonthKey(monthKey))}
                aria-label="Mês anterior"
                className="inline-flex h-9 w-9 items-center justify-center text-brand-graphite hover:bg-brand-ivory cursor-pointer rounded-l-[6px]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 px-3 text-[13px] font-semibold text-brand-black min-w-[148px] justify-center">
                <Calendar className="h-3.5 w-3.5 text-brand-muted" />
                {formatMonthLabel(monthKey)}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey(getNextMonthKey(monthKey))}
                aria-label="Próximo mês"
                className="inline-flex h-9 w-9 items-center justify-center text-brand-graphite hover:bg-brand-ivory cursor-pointer rounded-r-[6px]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <Button
            size="sm"
            onClick={() => {
              setEditingSale(null);
              setSaleModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Nova venda
          </Button>
        </div>
      </header>

      {/* Sub-abas do módulo Financeiro */}
      <nav aria-label="Seções do módulo Financeiro" className="flex flex-wrap gap-1.5 border-b border-brand-stone pb-3">
        {SUB_TABS.map((tab) => {
          const isActive = financeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFinanceSubTab(tab.id)}
              className={`rounded-[6px] px-3.5 py-2 text-[13px] font-medium transition-colors cursor-pointer ${
                isActive
                  ? 'bg-brand-black text-brand-ivory'
                  : 'bg-brand-white text-brand-graphite border border-brand-stone hover:bg-brand-ivory'
              }`}
            >
              {tab.label}
              {tab.id === 'recebimentos' && dashboard.billing.overdueCount > 0 ? (
                <span className="ml-2 inline-flex items-center justify-center rounded-full bg-brand-accent px-1.5 py-0.5 text-[10px] font-bold text-brand-white">
                  {dashboard.billing.overdueCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* SUB-ABA 1: PAINEL (TODO O PERÍODO, ÚLTIMOS 12 MESES, MÊS E RESUMO ANUAL) */}
      {financeSubTab === 'painel' ? (
        <div className="space-y-6">
          {panelMode !== 'anual' ? (
            <>
              {panelMode === 'month' && dashboard.sales.realized === 0 && finance.sales.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-brand-stone bg-brand-white px-4 py-2.5 text-[13px] text-brand-graphite">
                  <span>
                    Sem vendas em <strong>{formatMonthLabel(monthKey)}</strong>. Você possui{' '}
                    <strong>{finance.sales.length}</strong>{' '}
                    {finance.sales.length === 1 ? 'venda registrada' : 'vendas registradas'} em
                    outros meses.
                  </span>
                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPanelMode('all')}
                      className="font-semibold text-brand-accent hover:underline cursor-pointer"
                    >
                      Ver todo o período
                    </button>
                    <button
                      type="button"
                      onClick={() => setPanelMode('anual')}
                      className="font-semibold text-brand-black hover:underline cursor-pointer"
                    >
                      Resumo Anual
                    </button>
                  </div>
                </div>
              ) : null}

              {/* 4 Blocos principais */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-2.5">
                  <div className="editorial-label text-[11px] text-brand-muted">Vendas</div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-heading text-[28px] font-extrabold tabular-nums text-brand-black">
                      {dashboard.sales.realized}
                    </span>
                    <span className="text-[12px] font-semibold text-brand-muted tabular-nums">
                      Meta: {dashboard.sales.goal} ({formatRatioPct(dashboard.sales.pct)})
                    </span>
                  </div>
                  <div className="text-[12px] text-brand-muted pt-1 border-t border-brand-stone/60 flex justify-between">
                    <span>Faltantes</span>
                    <span className="font-medium text-brand-black tabular-nums">
                      {dashboard.sales.remaining}
                    </span>
                  </div>
                </section>

                <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-2.5">
                  <div className="editorial-label text-[11px] text-brand-muted">Faturamento</div>
                  <div className="font-heading text-[26px] font-extrabold tabular-nums text-brand-black">
                    {formatBRL(dashboard.revenue.sold)}
                  </div>
                  <div className="text-[12px] text-brand-muted pt-1 border-t border-brand-stone/60 space-y-1">
                    <div className="flex justify-between">
                      <span>Meta ({formatRatioPct(dashboard.revenue.pct)})</span>
                      <span className="font-medium text-brand-black tabular-nums">
                        {formatBRL(dashboard.revenue.goal)}
                      </span>
                    </div>
                    {dashboard.revenue.recurring > 0 ? (
                      <div className="flex justify-between">
                        <span>Pontual / Recorrente</span>
                        <span className="tabular-nums">
                          {formatBRL(dashboard.revenue.oneTime)} / {formatBRL(dashboard.revenue.recurring)}
                        </span>
                      </div>
                    ) : (
                      <div className="flex justify-between">
                        <span>Faltante</span>
                        <span className="tabular-nums">{formatBRL(dashboard.revenue.remaining)}</span>
                      </div>
                    )}
                    {mrrSummary.activeCount > 0 ? (
                      <div className="flex justify-between">
                        <span>MRR ativo ({mrrSummary.activeCount})</span>
                        <span className="font-medium text-brand-black tabular-nums">
                          {formatBRL(mrrSummary.monthlyAmount)}/mês
                        </span>
                      </div>
                    ) : null}
                  </div>
                </section>

                <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-2.5">
                  <div className="editorial-label text-[11px] text-brand-muted">
                    {panelMode === 'month' ? 'Caixa do mês' : 'Caixa consolidado'}
                  </div>
                  <div className="font-heading text-[26px] font-extrabold tabular-nums text-brand-black">
                    {formatBRL(dashboard.cash.cashResult)}
                  </div>
                  <div className="text-[12px] text-brand-muted pt-1 border-t border-brand-stone/60 space-y-1">
                    <div className="flex justify-between">
                      <span>Recebido</span>
                      <span className="font-medium text-[#1D6A40] tabular-nums">
                        {formatBRL(dashboard.cash.received)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Despesas pagas</span>
                      <span className="tabular-nums">{formatBRL(dashboard.cash.expensesPaid)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>A receber no período</span>
                      <span className="tabular-nums">{formatBRL(dashboard.cash.openReceivable)}</span>
                    </div>
                  </div>
                </section>

                <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-2.5">
                  <div className="editorial-label text-[11px] text-brand-muted">Resultado</div>
                  <div className="font-heading text-[26px] font-extrabold tabular-nums text-brand-black">
                    {formatBRL(dashboard.result.estimatedResult)}
                  </div>
                  <div className="text-[12px] text-brand-muted pt-1 border-t border-brand-stone/60 space-y-1">
                    <div className="flex justify-between">
                      <span>Lucro bruto</span>
                      <span className="font-medium text-brand-black tabular-nums">
                        {formatBRL(dashboard.result.grossProfit)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Despesas operacionais</span>
                      <span className="tabular-nums">
                        {formatBRL(dashboard.result.operationalExpenses)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Ticket médio</span>
                      <span className="font-medium text-brand-black tabular-nums">
                        {formatBRL(dashboard.result.averageTicket)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>

              {/* Ritmo do mês (modo mensal) ou Custos e Margem (consolidado) + Cobrança */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {panelMode === 'month' && dashboard.pace ? (
                  <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="editorial-label text-[11px] text-brand-muted">Ritmo do mês</span>
                      <StatusPill status={dashboard.pace.status} />
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-[13px]">
                      <div>
                        <div className="text-brand-muted text-[12px]">Dias decorridos</div>
                        <div className="font-semibold tabular-nums text-[16px]">
                          {dashboard.pace.daysElapsed}
                        </div>
                      </div>
                      <div>
                        <div className="text-brand-muted text-[12px]">Dias restantes</div>
                        <div className="font-semibold tabular-nums text-[16px]">
                          {dashboard.pace.daysRemaining}
                        </div>
                      </div>
                      <div>
                        <div className="text-brand-muted text-[12px]">Vendas/dia nec.</div>
                        <div className="font-semibold tabular-nums text-[16px]">
                          {dashboard.pace.salesPerDayNeeded.toLocaleString('pt-BR', {
                            maximumFractionDigits: 2,
                          })}
                        </div>
                      </div>
                    </div>
                  </section>
                ) : (
                  <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="editorial-label text-[11px] text-brand-muted">
                        Custos e margem ({dashboard.periodLabel})
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-[13px]">
                      <div>
                        <div className="text-brand-muted text-[12px]">Custos diretos</div>
                        <div className="font-semibold tabular-nums text-[16px]">
                          {formatBRL(dashboard.result.directCosts)}
                        </div>
                      </div>
                      <div>
                        <div className="text-brand-muted text-[12px]">Taxas de cartão</div>
                        <div className="font-semibold tabular-nums text-[16px]">
                          {formatBRL(dashboard.result.cardFees)}
                        </div>
                      </div>
                      <div>
                        <div className="text-brand-muted text-[12px]">Margem líquida</div>
                        <div className="font-semibold tabular-nums text-[16px]">
                          {dashboard.revenue.sold > 0
                            ? formatRatioPct(
                                dashboard.result.estimatedResult / dashboard.revenue.sold
                              )
                            : '-'}
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="editorial-label text-[11px] text-brand-muted">Cobrança</span>
                    {dashboard.billing.overdueCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRecFilter('overdue');
                          setFinanceSubTab('recebimentos');
                        }}
                        className="text-[12px] font-semibold text-brand-accent hover:underline cursor-pointer"
                      >
                        Ver vencidos
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-[13px]">
                    <div>
                      <div className="text-brand-muted text-[12px]">Parcelas vencidas</div>
                      <div
                        className={`font-semibold tabular-nums text-[16px] ${
                          dashboard.billing.overdueCount > 0 ? 'text-status-error' : 'text-brand-black'
                        }`}
                      >
                        {dashboard.billing.overdueCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-brand-muted text-[12px]">Valor vencido</div>
                      <div
                        className={`font-semibold tabular-nums text-[16px] ${
                          dashboard.billing.overdueAmount > 0 ? 'text-status-error' : 'text-brand-black'
                        }`}
                      >
                        {formatBRL(dashboard.billing.overdueAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-brand-muted text-[12px]">Recebimentos</div>
                      <div className="font-semibold tabular-nums text-[16px]">
                        {dashboard.billing.registeredCount}
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              {/* Desempenho por Produto */}
              <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
                <div className="flex items-center justify-between border-b border-brand-stone px-4 py-3">
                  <h2 className="font-heading text-[15px] font-bold text-brand-black">
                    Desempenho por serviço ({dashboard.periodLabel})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setFinanceSubTab('metas')}
                    className="text-[12px] font-medium text-brand-accent hover:underline cursor-pointer"
                  >
                    Gerenciar metas e serviços
                  </button>
                </div>
                {dashboard.byProduct.length === 0 ? (
                  <div className="p-6 text-center text-[13px] text-brand-muted">
                    Nenhum serviço cadastrado ainda. Cadastre seus serviços em Metas e Serviços para
                    acompanhar metas por produto.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.06em] text-brand-muted">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Serviço</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Meta qtd.</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Realizado</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Meta fat.</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Faturamento</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-brand-stone/60">
                        {dashboard.byProduct.map((row) => (
                          <tr key={row.productId} className="hover:bg-brand-ivory/40">
                            <td className="px-4 py-2.5 font-medium text-brand-black">
                              {row.productName}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-brand-graphite">
                              {row.goalQty}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-brand-black">
                              {row.realizedQty}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-brand-graphite">
                              {formatBRL(row.goalRevenue)}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-brand-black">
                              {formatBRL(row.realizedRevenue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          ) : (
            /* VISÃO ANUAL */
            <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
              <div className="border-b border-brand-stone px-4 py-3">
                <h2 className="font-heading text-[15px] font-bold text-brand-black">
                  Resumo Anual ({selectedYear})
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[12px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.04em] text-brand-muted">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Mês</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Meta</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Vendas</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Meta fat.</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Faturamento</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Recebido</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Desp. oper.</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Res. estimado</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Res. caixa</th>
                      <th className="px-3 py-2.5 font-semibold text-right">Ticket médio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/60 tabular-nums">
                    {annual.months.map((m) => (
                      <tr
                        key={m.monthKey}
                        onClick={() => {
                          setMonthKey(m.monthKey);
                          setPanelMode('month');
                        }}
                        className={`cursor-pointer hover:bg-brand-ivory/60 ${
                          m.monthKey === monthKey ? 'bg-brand-ivory/80 font-medium' : ''
                        }`}
                      >
                        <td className="px-3 py-2 capitalize font-medium text-brand-black">
                          {m.label}
                        </td>
                        <td className="px-3 py-2 text-right text-brand-muted">{m.salesGoal}</td>
                        <td className="px-3 py-2 text-right text-brand-black">{m.salesRealized}</td>
                        <td className="px-3 py-2 text-right text-brand-muted">
                          {formatBRL(m.revenueGoal)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-brand-black">
                          {formatBRL(m.revenueSold)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#1D6A40]">
                          {formatBRL(m.cashReceived)}
                        </td>
                        <td className="px-3 py-2 text-right text-brand-graphite">
                          {formatBRL(m.operationalExpenses)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-brand-black">
                          {formatBRL(m.estimatedResult)}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-brand-black">
                          {formatBRL(m.cashResult)}
                        </td>
                        <td className="px-3 py-2 text-right text-brand-graphite">
                          {m.averageTicket > 0 ? formatBRL(m.averageTicket) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-brand-stone bg-brand-ivory font-semibold tabular-nums text-brand-black">
                    <tr>
                      <td className="px-3 py-2.5">TOTAL</td>
                      <td className="px-3 py-2.5 text-right">{annual.totals.salesGoal}</td>
                      <td className="px-3 py-2.5 text-right">{annual.totals.salesRealized}</td>
                      <td className="px-3 py-2.5 text-right">
                        {formatBRL(annual.totals.revenueGoal)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatBRL(annual.totals.revenueSold)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#1D6A40]">
                        {formatBRL(annual.totals.cashReceived)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatBRL(annual.totals.operationalExpenses)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatBRL(annual.totals.estimatedResult)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatBRL(annual.totals.cashResult)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {annual.totals.averageTicket > 0
                          ? formatBRL(annual.totals.averageTicket)
                          : '-'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}
        </div>
      ) : null}

      {/* SUB-ABA 2: VENDAS E RECEBIMENTOS */}
      {financeSubTab === 'recebimentos' ? (
        <div className="space-y-6">
          {/* Lista de Recebimentos */}
          <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
            <div className="border-b border-brand-stone px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-[15px] font-bold text-brand-black">
                Recebimentos e parcelas ({filteredReceivables.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Ordenar vendas e recebimentos"
                  className="h-8 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-black focus:border-brand-accent focus:outline-none cursor-pointer"
                  value={listSort}
                  onChange={(e) => setListSort(e.target.value)}
                >
                  <option value="date_desc">Mais recentes</option>
                  <option value="date_asc">Mais antigos</option>
                  <option value="code_asc">Código (A-Z)</option>
                  <option value="code_desc">Código (Z-A)</option>
                </select>
                <select
                  aria-label="Filtrar status dos recebimentos"
                  className="h-8 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-black focus:border-brand-accent focus:outline-none cursor-pointer"
                  value={recFilter}
                  onChange={(e) => setRecFilter(e.target.value)}
                >
                  <option value="all">Todos</option>
                  <option value="open">Em aberto</option>
                  <option value="overdue">Vencidos</option>
                  <option value="paid">Recebidos</option>
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditingRec(null);
                    setRecModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nova parcela
                </Button>
              </div>
            </div>
            {filteredReceivables.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-brand-muted">
                Nenhum recebimento encontrado para os filtros selecionados.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.05em] text-brand-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Venda / Cliente</th>
                      <th className="px-4 py-2.5 font-semibold">Parcela</th>
                      <th className="px-4 py-2.5 font-semibold">Vencimento</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Previsto</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Recebido</th>
                      <th className="px-4 py-2.5 font-semibold text-right">A receber</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/60">
                    {filteredReceivables.map(({ rec, sale, recurrence, metrics }) => (
                      <tr key={rec.id} className="hover:bg-brand-ivory/40">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-brand-black">
                            {sale
                              ? `${sale.code} (${sale.clientName})`
                              : recurrence
                                ? `Recorrente (${recurrence.clientName})`
                                : 'Sem venda vinculada'}
                          </div>
                          <div className="text-[12px] text-brand-muted">
                            {sale?.productName ||
                              recurrence?.productName ||
                              rec.notes ||
                              rec.paymentMethod}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-brand-graphite">
                          {rec.installmentLabel}
                          <div className="text-[11px] text-brand-muted">{rec.paymentMethod}</div>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-brand-graphite">
                          {formatLocalDateShort(rec.dueDate, false)}
                          {metrics.daysOverdue > 0 ? (
                            <div className="text-[11px] font-medium text-status-error">
                              {metrics.daysOverdue}d em atraso
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatBRL(rec.expectedAmount)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-[#1D6A40]">
                          {rec.receivedAmount > 0 ? formatBRL(rec.receivedAmount) : '-'}
                          {rec.cardFee > 0 ? (
                            <div className="text-[11px] text-brand-muted">
                              Taxa: {formatBRL(rec.cardFee)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {metrics.balance > 0 ? (
                            <span className="font-medium text-brand-black">
                              {formatBRL(metrics.balance)}
                            </span>
                          ) : (
                            <span className="text-brand-muted">-</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusPill status={metrics.status} />
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {metrics.status !== 'Recebido' ? (
                              <button
                                type="button"
                                onClick={() => handleQuickReceive(rec)}
                                title="Marcar como recebido hoje"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#1D6A40] hover:bg-[#E8F4ED] cursor-pointer"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRec(rec);
                                setRecModalOpen(true);
                              }}
                              title="Editar ou excluir recebimento"
                              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone px-2.5 text-[12px] font-medium text-brand-black hover:bg-brand-ivory cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Lista de Vendas */}
          <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
            <div className="border-b border-brand-stone px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-[15px] font-bold text-brand-black">
                Vendas registradas ({filteredSales.length})
              </h2>
              <select
                aria-label="Ordenar vendas registradas"
                className="h-8 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-black focus:border-brand-accent focus:outline-none cursor-pointer"
                value={listSort}
                onChange={(e) => setListSort(e.target.value)}
              >
                <option value="date_desc">Mais recentes</option>
                <option value="date_asc">Mais antigos</option>
                <option value="code_asc">Código (A-Z)</option>
                <option value="code_desc">Código (Z-A)</option>
              </select>
            </div>
            {filteredSales.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-brand-muted">
                Nenhuma venda registrada neste período.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.05em] text-brand-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Código / Data</th>
                      <th className="px-4 py-2.5 font-semibold">Cliente</th>
                      <th className="px-4 py-2.5 font-semibold">Serviço</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Valor</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Lucro bruto</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/60">
                    {filteredSales.map((sale) => {
                      const sm = computeSaleMetrics(sale, finance.expenses);
                      return (
                        <tr key={sale.id} className="hover:bg-brand-ivory/40">
                          <td className="px-4 py-2.5 tabular-nums">
                            <div className="font-semibold text-brand-black">{sale.code}</div>
                            <div className="text-[12px] text-brand-muted">
                              {formatLocalDateShort(sale.saleDate, false)}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 font-medium text-brand-black">
                            {sale.clientName}
                            {sale.channel ? (
                              <div className="text-[11px] text-brand-muted">{sale.channel}</div>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5 text-brand-graphite">
                            {sale.productName}
                            {sale.quantity > 1 ? ` (x${sale.quantity})` : ''}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-brand-black">
                            {formatBRL(sale.totalValue)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-brand-graphite">
                            {formatBRL(sm.grossProfit)}
                            {sm.directCost > 0 ? (
                              <div className="text-[11px] text-brand-muted">
                                Custo: {formatBRL(sm.directCost)}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusPill status={sale.status} />
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSale(sale);
                                setSaleModalOpen(true);
                              }}
                              title="Editar ou excluir venda"
                              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone px-2.5 text-[12px] font-medium text-brand-black hover:bg-brand-ivory cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Editar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* SUB-ABA 2.5: RECORRÊNCIAS */}
      {financeSubTab === 'recorrencias' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-1">
              <div className="editorial-label text-[11px] text-brand-muted">Contratos ativos</div>
              <div className="font-heading text-[26px] font-extrabold tabular-nums text-brand-black">
                {mrrSummary.activeCount}
              </div>
              <div className="text-[12px] text-brand-muted">
                {(finance.recurrences || []).length} cadastrados no total
              </div>
            </section>

            <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 space-y-1">
              <div className="editorial-label text-[11px] text-brand-muted">
                Receita recorrente (MRR)
              </div>
              <div className="font-heading text-[26px] font-extrabold tabular-nums text-brand-black">
                {formatBRL(mrrSummary.monthlyAmount)}
              </div>
              <div className="text-[12px] text-brand-muted">Valor mensal recorrente ativo</div>
            </section>

            <section className="rounded-[8px] border border-brand-stone bg-brand-white p-4 flex flex-col justify-between gap-2">
              <div>
                <div className="editorial-label text-[11px] text-brand-muted">
                  Mensalidades ({formatMonthLabel(monthKey)})
                </div>
                <div className="mt-1 text-[13px] text-brand-graphite">
                  {missingRecurrenceReceivables.length > 0 ? (
                    <>
                      <strong>{missingRecurrenceReceivables.length}</strong>{' '}
                      {missingRecurrenceReceivables.length === 1
                        ? 'mensalidade pronta'
                        : 'mensalidades prontas'}{' '}
                      para gerar em Recebimentos.
                    </>
                  ) : (
                    'Todas as mensalidades ativas do mês já foram geradas.'
                  )}
                </div>
              </div>
              <div>
                <Button
                  size="sm"
                  variant={missingRecurrenceReceivables.length > 0 ? 'primary' : 'secondary'}
                  onClick={handleGenerateMonthRecurrences}
                  disabled={missingRecurrenceReceivables.length === 0}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Gerar mensalidades do mês
                </Button>
              </div>
            </section>
          </div>

          <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
            <div className="border-b border-brand-stone px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-[15px] font-bold text-brand-black">
                  Clientes e contratos recorrentes ({(finance.recurrences || []).length})
                </h2>
                <p className="text-[12px] text-brand-muted">
                  Mensalidades somam no Faturamento e no Caixa sem duplicar novas vendas.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setEditingRecurrence(null);
                  setRecurrenceModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Nova recorrência
              </Button>
            </div>

            {(finance.recurrences || []).length === 0 ? (
              <div className="p-8 text-center text-[13px] text-brand-muted">
                Nenhum contrato recorrente cadastrado ainda. Cadastre seus clientes mensais (ex.:
                Gestão Instagram) para controlar o MRR e gerar parcelas mensais em 1 clique.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.05em] text-brand-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Cliente / Serviço</th>
                      <th className="px-4 py-2.5 font-semibold">Vencimento</th>
                      <th className="px-4 py-2.5 font-semibold">Início</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Valor mensal</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/60">
                    {(finance.recurrences || []).map((item) => (
                      <tr key={item.id} className="hover:bg-brand-ivory/40">
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-brand-black">{item.clientName}</div>
                          <div className="text-[12px] text-brand-muted">
                            {item.productName} · {item.paymentMethod}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-brand-graphite">
                          Todo dia {String(item.billingDay).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums text-brand-graphite">
                          {formatLocalDateShort(item.startsOn, false)}
                          {item.endsOn ? (
                            <div className="text-[11px] text-brand-muted">
                              Fim: {formatLocalDateShort(item.endsOn, false)}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-brand-black">
                          {formatBRL(item.monthlyValue)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusPill status={item.status} />
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRecurrence(item);
                              setRecurrenceModalOpen(true);
                            }}
                            title="Editar ou excluir recorrência"
                            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone px-2.5 text-[12px] font-medium text-brand-black hover:bg-brand-ivory cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : null}

      {/* SUB-ABA 3: DESPESAS */}
      {financeSubTab === 'despesas' ? (
        <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
          <div className="border-b border-brand-stone px-4 py-3 flex items-center justify-between gap-3">
            <h2 className="font-heading text-[15px] font-bold text-brand-black">
              Despesas registradas ({filteredExpenses.length})
            </h2>
            <Button
              size="sm"
              onClick={() => {
                setEditingExp(null);
                setExpModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Nova despesa
            </Button>
          </div>
          {filteredExpenses.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-brand-muted">
                Nenhuma despesa registrada neste período.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.05em] text-brand-muted">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Data / Venc.</th>
                      <th className="px-4 py-2.5 font-semibold">Descrição</th>
                      <th className="px-4 py-2.5 font-semibold">Tipo / Categoria</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Valor</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Pago</th>
                      <th className="px-4 py-2.5 font-semibold">Status</th>
                      <th className="px-4 py-2.5 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/60">
                    {filteredExpenses.map(({ exp, metrics }) => {
                      const linkedSale = exp.saleId ? salesMap.get(exp.saleId) : null;
                      return (
                        <tr key={exp.id} className="hover:bg-brand-ivory/40">
                          <td className="px-4 py-2.5 tabular-nums text-brand-graphite">
                            <div>{formatLocalDateShort(exp.expenseDate, false)}</div>
                            {exp.dueDate ? (
                              <div className="text-[11px] text-brand-muted">
                                Venc.: {formatLocalDateShort(exp.dueDate, false)}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-medium text-brand-black">{exp.description}</div>
                            {linkedSale ? (
                              <div className="text-[11px] text-brand-muted">
                                Venda {linkedSale.code} ({linkedSale.clientName})
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5 text-brand-graphite">
                            <div>{exp.expenseType}</div>
                            <div className="text-[11px] text-brand-muted">{exp.category}</div>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums font-semibold text-brand-black">
                            {formatBRL(exp.amount)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-brand-graphite">
                            {exp.paidAmount > 0 ? formatBRL(exp.paidAmount) : '-'}
                          </td>
                          <td className="px-4 py-2.5">
                            <StatusPill status={metrics.status} />
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {metrics.status !== 'Pago' ? (
                                <button
                                  type="button"
                                  onClick={() => handleQuickPayExpense(exp)}
                                  title="Marcar como paga hoje"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#1D6A40] hover:bg-[#E8F4ED] cursor-pointer"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingExp(exp);
                                  setExpModalOpen(true);
                                }}
                                title="Editar ou excluir despesa"
                                className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone px-2.5 text-[12px] font-medium text-brand-black hover:bg-brand-ivory cursor-pointer"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Editar
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
        </section>
      ) : null}

      {/* SUB-ABA 4: METAS E SERVIÇOS */}
      {financeSubTab === 'metas' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Metas Mensais */}
          <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-stone px-4 py-3">
              <div>
                <h2 className="font-heading text-[15px] font-bold text-brand-black">
                  Metas de {formatMonthLabel(monthKey)}
                </h2>
                <p className="text-[12px] text-brand-muted">
                  Total: {monthlyDashboard.sales.goal} vendas ({formatBRL(monthlyDashboard.revenue.goal)})
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button size="sm" variant="secondary" onClick={handleCopyPreviousMonthGoals}>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar mês anterior
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingGoal(null);
                    setGoalModalOpen(true);
                  }}
                  disabled={finance.products.length === 0}
                >
                  <Plus className="h-4 w-4" />
                  Nova meta
                </Button>
              </div>
            </div>

            {monthGoals.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-brand-muted">
                Nenhuma meta definida para {formatMonthLabel(monthKey)}.
              </div>
            ) : (
              <ul className="divide-y divide-brand-stone/60">
                {monthGoals.map((goal) => {
                  const prod = productsMap.get(goal.productId);
                  const eff = getEffectiveProductPriceForMonth(
                    finance.productPrices,
                    goal.productId,
                    monthKey
                  );
                  const refPrice = eff ? eff.listPrice : 0;
                  const targetRev = roundMoney(goal.targetQuantity * refPrice);
                  return (
                    <li
                      key={goal.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-brand-ivory/40"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[14px] text-brand-black truncate">
                          {prod?.name || 'Serviço removido'}
                        </div>
                        <div className="text-[12px] text-brand-muted tabular-nums">
                          {goal.targetQuantity} vendas x {formatBRL(refPrice)} ={' '}
                          <span className="font-semibold text-brand-black">
                            {formatBRL(targetRev)}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGoal(goal);
                            setGoalModalOpen(true);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone px-2.5 text-[12px] font-medium text-brand-black hover:bg-brand-ivory cursor-pointer"
                          title="Editar ou excluir meta"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Editar
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Catálogo de Serviços e Histórico de Preços */}
          <section className="rounded-[8px] border border-brand-stone bg-brand-white overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-brand-stone px-4 py-3">
              <div>
                <h2 className="font-heading text-[15px] font-bold text-brand-black">
                  Catálogo de serviços e preços
                </h2>
                <p className="text-[12px] text-brand-muted">
                  Histórico de vigências preserva valores de vendas anteriores.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Novo serviço
              </Button>
            </div>

            {finance.products.length === 0 ? (
              <div className="p-6 text-center text-[13px] text-brand-muted">
                Cadastre seus serviços (ex.: Landing Page, BioLink, Social Media) com o preço
                inicial de tabela.
              </div>
            ) : (
              <ul className="divide-y divide-brand-stone/60">
                {finance.products.map((prod) => {
                  const prices = finance.productPrices
                    .filter((p) => p.productId === prod.id)
                    .sort((a, b) => String(b.startsOn).localeCompare(String(a.startsOn)));
                  const currentPrice = getEffectiveProductPrice(
                    finance.productPrices,
                    prod.id,
                    today
                  );

                  return (
                    <li key={prod.id} className="px-4 py-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-mono text-brand-muted">
                              {prod.code}
                            </span>
                            <span className="font-semibold text-[14px] text-brand-black">
                              {prod.name}
                            </span>
                            {!prod.active ? (
                              <span className="rounded-[4px] bg-brand-ivory px-1.5 py-0.5 text-[10px] text-brand-muted border border-brand-stone">
                                Inativo
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[12px] text-brand-muted">
                            {prod.category} · Preço atual:{' '}
                            <span className="font-semibold text-brand-black tabular-nums">
                              {currentPrice ? formatBRL(currentPrice.listPrice) : 'Sem vigência'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(prod);
                              setProductModalOpen(true);
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone px-2.5 text-[12px] font-medium text-brand-black hover:bg-brand-ivory cursor-pointer"
                            title="Editar serviço, preços e vigências"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Editar
                          </button>
                        </div>
                      </div>

                      {prices.length > 0 ? (
                        <div className="pl-2 border-l-2 border-brand-stone/80 space-y-1">
                          {prices.map((pr) => (
                            <div
                              key={pr.id}
                              className="flex items-center justify-between gap-2 text-[11px] text-brand-muted"
                            >
                              <span className="tabular-nums">
                                <strong className="text-brand-graphite">
                                  {formatBRL(pr.listPrice)}
                                </strong>{' '}
                                de {formatLocalDateShort(pr.startsOn, false)} até{' '}
                                {pr.endsOn ? formatLocalDateShort(pr.endsOn, false) : 'vigente'}
                                {pr.notes ? ` (${pr.notes})` : ''}
                              </span>
                              {prices.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => deleteProductPrice(pr.id)}
                                  className="text-brand-muted hover:text-status-error cursor-pointer"
                                  title="Remover vigência"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {/* Modais */}
      <SaleModal
        open={saleModalOpen}
        onOpenChange={setSaleModalOpen}
        editingSale={editingSale}
        contacts={contacts}
        products={finance.products}
        productPrices={finance.productPrices}
        existingSales={finance.sales}
        onSaveSaleWithReceivables={saveSaleWithReceivables}
        onSaveSale={saveSale}
        onDeleteSale={deleteSale}
      />

      <ReceivableModal
        open={recModalOpen}
        onOpenChange={setRecModalOpen}
        editingReceivable={editingRec}
        sales={finance.sales}
        onSave={saveReceivable}
        onDeleteReceivable={deleteReceivable}
      />

      <ExpenseModal
        open={expModalOpen}
        onOpenChange={setExpModalOpen}
        editingExpense={editingExp}
        sales={finance.sales}
        onSave={saveExpense}
        onDeleteExpense={deleteExpense}
      />

      <ProductModal
        open={productModalOpen}
        onOpenChange={setProductModalOpen}
        editingProduct={editingProduct}
        existingProducts={finance.products}
        existingPrices={finance.productPrices}
        onSave={saveProduct}
        onSavePrice={saveProductPrice}
        onDeletePrice={deleteProductPrice}
        onDeleteProduct={deleteProduct}
      />

      <GoalModal
        open={goalModalOpen}
        onOpenChange={setGoalModalOpen}
        monthKey={monthKey}
        editingGoal={editingGoal}
        products={finance.products}
        productPrices={finance.productPrices}
        onSave={saveMonthlyGoal}
        onDeleteGoal={deleteMonthlyGoal}
      />

      <RecurrenceModal
        open={recurrenceModalOpen}
        onOpenChange={setRecurrenceModalOpen}
        editingRecurrence={editingRecurrence}
        contacts={contacts}
        products={finance.products}
        productPrices={finance.productPrices}
        onSave={saveRecurrence}
        onDeleteRecurrence={deleteRecurrence}
      />
    </div>
  );
}
