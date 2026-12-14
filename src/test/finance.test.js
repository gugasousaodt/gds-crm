import { describe, expect, it } from 'vitest';
import {
  buildInstallmentsForSale,
  computeActiveMrrSummary,
  computeAnnualSummary,
  computeExpenseMetrics,
  computeMonthlyDashboard,
  computePeriodDashboard,
  computeReceivableMetrics,
  computeSaleMetrics,
  createExpenseRecord,
  createMonthlyGoalRecord,
  createProductPriceRecord,
  createProductRecord,
  createReceivableRecord,
  createRecurrenceRecord,
  createSaleRecord,
  getEffectiveProductPrice,
  getMissingRecurrenceReceivablesForMonth,
  getOverdueReceivablesSummary,
} from '../domain/finance.js';

describe('Domínio Financeiro e Comercial', () => {
  it('resolve preço vigente por data sem afetar histórico anterior', () => {
    const product = createProductRecord({ id: 'p1', code: 'P001', name: 'Landing Page' });
    const prices = [
      createProductPriceRecord({
        id: 'pr1',
        productId: product.id,
        startsOn: '2026-09-01',
        endsOn: '2026-10-31',
        listPrice: 497,
      }),
      createProductPriceRecord({
        id: 'pr2',
        productId: product.id,
        startsOn: '2026-11-01',
        endsOn: '',
        listPrice: 797,
      }),
    ];

    expect(getEffectiveProductPrice(prices, product.id, '2026-09-15')?.listPrice).toBe(497);
    expect(getEffectiveProductPrice(prices, product.id, '2026-10-31')?.listPrice).toBe(497);
    expect(getEffectiveProductPrice(prices, product.id, '2026-11-01')?.listPrice).toBe(797);
    expect(getEffectiveProductPrice(prices, product.id, '2026-08-31')).toBeNull();
  });

  it('calcula status e saldo de recebimentos considerando taxa do cartão e atraso', () => {
    const paidWithCardFee = createReceivableRecord({
      saleId: 's1',
      expectedAmount: 600,
      receivedAmount: 574,
      cardFee: 26,
      receivedDate: '2026-09-10',
      dueDate: '2026-09-10',
    });
    expect(computeReceivableMetrics(paidWithCardFee, '2026-09-15')).toEqual({
      status: 'Recebido',
      balance: 0,
      settled: 600,
      daysOverdue: 0,
    });

    const overdue = createReceivableRecord({
      saleId: 's2',
      expectedAmount: 248.5,
      receivedAmount: 0,
      dueDate: '2026-09-10',
    });
    expect(computeReceivableMetrics(overdue, '2026-09-15')).toEqual({
      status: 'Vencido',
      balance: 248.5,
      settled: 0,
      daysOverdue: 5,
    });

    const partial = createReceivableRecord({
      saleId: 's3',
      expectedAmount: 500,
      receivedAmount: 200,
      dueDate: '2026-09-20',
    });
    expect(computeReceivableMetrics(partial, '2026-09-15').status).toBe('Parcial');
    expect(computeReceivableMetrics(partial, '2026-09-15').balance).toBe(300);
  });

  it('gera parcelas 50% + 50% preservando centavos exatos', () => {
    const sale = createSaleRecord({
      id: 's_lp',
      clientName: 'Cliente Teste',
      productName: 'Landing Page',
      saleDate: '2026-10-01',
      listPrice: 497,
      totalValue: 497,
    });
    const parcels = buildInstallmentsForSale({
      sale,
      mode: 'split_50_50',
      firstDueDate: '2026-10-01',
      secondDueDate: '2026-10-15',
      markFirstPaid: true,
    });

    expect(parcels).toHaveLength(2);
    expect(parcels[0].expectedAmount).toBe(248.5);
    expect(parcels[0].receivedAmount).toBe(248.5);
    expect(parcels[1].expectedAmount).toBe(248.5);
    expect(parcels[1].receivedAmount).toBe(0);
    expect(parcels[0].expectedAmount + parcels[1].expectedAmount).toBe(497);
  });

  it('calcula Dashboard mensal e Resumo anual alinhados às fórmulas da planilha', () => {
    const pLP = createProductRecord({ id: 'p_lp', code: 'P001', name: 'Landing Page' });
    const pSM = createProductRecord({ id: 'p_sm', code: 'P002', name: 'Social Media' });
    const products = [pLP, pSM];

    const productPrices = [
      createProductPriceRecord({ productId: pLP.id, startsOn: '2026-09-01', listPrice: 497 }),
      createProductPriceRecord({ productId: pSM.id, startsOn: '2026-09-01', listPrice: 600 }),
    ];

    const goals = [
      createMonthlyGoalRecord({ monthKey: '2026-09', productId: pLP.id, targetQuantity: 2 }),
      createMonthlyGoalRecord({ monthKey: '2026-09', productId: pSM.id, targetQuantity: 1 }),
    ];

    const sale1 = createSaleRecord({
      id: 's1',
      code: 'V0001',
      clientName: 'Cliente A',
      productId: pLP.id,
      productName: pLP.name,
      saleDate: '2026-09-04',
      quantity: 1,
      listPrice: 497,
      status: 'Entregue',
    });
    const sale2 = createSaleRecord({
      id: 's2',
      code: 'V0002',
      clientName: 'Cliente B',
      productId: pSM.id,
      productName: pSM.name,
      saleDate: '2026-09-10',
      quantity: 1,
      listPrice: 600,
      status: 'Fechada',
    });
    const saleCancelled = createSaleRecord({
      id: 's3',
      code: 'V0003',
      clientName: 'Cliente C',
      productId: pLP.id,
      productName: pLP.name,
      saleDate: '2026-09-12',
      quantity: 1,
      listPrice: 497,
      status: 'Cancelada',
    });
    const sales = [sale1, sale2, saleCancelled];

    const receivables = [
      createReceivableRecord({
        saleId: sale1.id,
        expectedAmount: 497,
        receivedAmount: 497,
        receivedDate: '2026-09-04',
        dueDate: '2026-09-04',
        paymentMethod: 'PIX',
      }),
      createReceivableRecord({
        saleId: sale2.id,
        expectedAmount: 600,
        receivedAmount: 574,
        cardFee: 26,
        receivedDate: '2026-09-10',
        dueDate: '2026-09-10',
        paymentMethod: 'Cartão',
      }),
    ];

    const expenses = [
      createExpenseRecord({
        expenseDate: '2026-09-14',
        dueDate: '2026-09-14',
        category: 'Ferramentas',
        description: 'Canva',
        expenseType: 'Operacional fixa',
        amount: 49.9,
        paidDate: '2026-09-14',
        paidAmount: 49.9,
      }),
      createExpenseRecord({
        expenseDate: '2026-09-05',
        dueDate: '2026-09-05',
        category: 'Freelancer / Terceiros',
        description: 'Ilustração',
        expenseType: 'Custo direto',
        saleId: sale1.id,
        amount: 100,
        paidDate: '2026-09-05',
        paidAmount: 100,
      }),
    ];

    expect(computeSaleMetrics(sale1, expenses)).toEqual({
      isRecognized: true,
      directCost: 100,
      recognizedRevenue: 497,
      grossProfit: 397,
    });
    expect(computeExpenseMetrics(expenses[0], '2026-09-20').status).toBe('Pago');

    const dash = computeMonthlyDashboard({
      monthKey: '2026-09',
      products,
      productPrices,
      goals,
      sales,
      receivables,
      expenses,
      todayYmd: '2026-09-15',
    });

    expect(dash.sales.goal).toBe(3);
    expect(dash.sales.realized).toBe(2);
    expect(dash.sales.remaining).toBe(1);
    expect(dash.revenue.goal).toBe(1594); // 2*497 + 1*600
    expect(dash.revenue.sold).toBe(1097); // 497 + 600 (cancelada ignorada)
    expect(dash.cash.received).toBe(1071); // 497 + 574
    expect(dash.cash.expensesPaid).toBe(149.9); // 49.9 + 100
    expect(dash.cash.cashResult).toBe(921.1);
    expect(dash.result.directCosts).toBe(100);
    expect(dash.result.grossProfit).toBe(997); // 1097 - 100
    expect(dash.result.operationalExpenses).toBe(49.9);
    expect(dash.result.cardFees).toBe(26);
    expect(dash.result.estimatedResult).toBe(921.1); // 997 - 49.9 - 26
    expect(dash.pace.status).toBe('No ritmo'); // 2/3 = 66.7% >= 15/30 = 50%

    const annual = computeAnnualSummary({
      year: 2026,
      products,
      productPrices,
      goals,
      sales,
      receivables,
      expenses,
      todayYmd: '2026-09-15',
    });
    expect(annual.months).toHaveLength(12);
    expect(annual.totals.revenueSold).toBe(1097);
    expect(annual.totals.cashReceived).toBe(1071);
    expect(annual.totals.estimatedResult).toBe(921.1);
  });

  it('resume parcelas vencidas ignorando vendas canceladas', () => {
    const sales = [
      createSaleRecord({ id: 's_ok', clientName: 'Ativo', status: 'Fechada', totalValue: 500 }),
      createSaleRecord({ id: 's_can', clientName: 'Cancelado', status: 'Cancelada', totalValue: 500 }),
    ];
    const receivables = [
      createReceivableRecord({ saleId: 's_ok', expectedAmount: 250, dueDate: '2026-10-01' }),
      createReceivableRecord({ saleId: 's_can', expectedAmount: 500, dueDate: '2026-10-01' }),
    ];

    const overdue = getOverdueReceivablesSummary(receivables, sales, '2026-10-10');
    expect(overdue.count).toBe(1);
    expect(overdue.totalAmount).toBe(250);
  });

  it('consolida vendas de vários meses em Todo o período e Últimos 12 meses', () => {
    const pLP = createProductRecord({ id: 'p_lp', code: 'P001', name: 'Landing Page' });
    const sales = [
      createSaleRecord({ id: 's_old', productId: pLP.id, productName: pLP.name, saleDate: '2025-01-10', totalValue: 300, status: 'Entregue' }),
      createSaleRecord({ id: 's_sep', productId: pLP.id, productName: pLP.name, saleDate: '2026-09-04', totalValue: 497, status: 'Entregue' }),
      createSaleRecord({ id: 's_out', productId: pLP.id, productName: pLP.name, saleDate: '2026-10-10', totalValue: 497, status: 'Entregue' }),
      createSaleRecord({ id: 's_nov', productId: pLP.id, productName: pLP.name, saleDate: '2026-11-26', totalValue: 497, status: 'Fechada' }),
    ];

    const allDash = computePeriodDashboard({
      periodMode: 'all',
      monthKey: '2026-12',
      products: [pLP],
      sales,
      todayYmd: '2026-12-14',
    });
    expect(allDash.sales.realized).toBe(4);
    expect(allDash.revenue.sold).toBe(1791);

    const last12Dash = computePeriodDashboard({
      periodMode: 'last_12m',
      monthKey: '2026-12',
      products: [pLP],
      sales,
      todayYmd: '2026-12-14',
    });
    expect(last12Dash.sales.realized).toBe(3);
    expect(last12Dash.revenue.sold).toBe(1491);
  });

  it('gera mensalidades recorrentes sem duplicar e soma no Faturamento/Caixa sem contar como nova venda', () => {
    const pIG = createProductRecord({ id: 'p_ig', code: 'P003', name: 'Gestão Instagram' });
    const rec1 = createRecurrenceRecord({
      id: 'rec_1',
      clientName: 'Nazaré Carvalho',
      productId: pIG.id,
      productName: pIG.name,
      monthlyValue: 300,
      billingDay: 10,
      startsOn: '2026-12-01',
      status: 'Ativa',
    });
    const rec2 = createRecurrenceRecord({
      id: 'rec_2',
      clientName: 'Letícia Trevisan',
      productId: pIG.id,
      productName: pIG.name,
      monthlyValue: 670,
      billingDay: 15,
      startsOn: '2026-11-01',
      status: 'Ativa',
    });

    expect(computeActiveMrrSummary([rec1, rec2])).toEqual({
      activeCount: 2,
      monthlyAmount: 970,
    });

    const missingDec = getMissingRecurrenceReceivablesForMonth([rec1, rec2], [], '2026-12');
    expect(missingDec).toHaveLength(2);
    expect(missingDec[0].installmentLabel).toBe('Mensalidade 12/2026');
    expect(missingDec[0].dueDate).toBe('2026-12-10');

    // Não gera duplicado se já existir
    expect(getMissingRecurrenceReceivablesForMonth([rec1, rec2], missingDec, '2026-12')).toHaveLength(0);

    // Quitando uma mensalidade e somando com 1 venda pontual
    const paidInstallment = { ...missingDec[0], receivedDate: '2026-12-10', receivedAmount: 300 };
    const openInstallment = missingDec[1];
    const oneTimeSale = createSaleRecord({
      id: 's_lp',
      clientName: 'Cliente Pontual',
      productName: 'Landing Page',
      saleDate: '2026-12-05',
      totalValue: 497,
      status: 'Fechada',
    });

    const dash = computeMonthlyDashboard({
      monthKey: '2026-12',
      products: [pIG],
      sales: [oneTimeSale],
      receivables: [paidInstallment, openInstallment],
      recurrences: [rec1, rec2],
      todayYmd: '2026-12-14',
    });

    expect(dash.sales.realized).toBe(1); // apenas a venda pontual
    expect(dash.revenue.oneTime).toBe(497);
    expect(dash.revenue.recurring).toBe(970);
    expect(dash.revenue.sold).toBe(1467); // 497 + 970
    expect(dash.cash.received).toBe(300);
    expect(dash.mrr.monthlyAmount).toBe(970);
  });
});
