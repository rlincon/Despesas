import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInvoiceMonth,
  createCardPurchaseSeries,
  createTransactionSeries,
  getAccountBalances,
  getAllLedgerRows,
  getCardInvoiceSummary,
  getCardMetrics,
  getCategoryBreakdown,
  getDailyBalanceSeries,
  getDueDateAlerts,
  getFutureCommitments,
  getMonthLedgerRows,
  getMonthlyCashFlowSeries,
  getPriorUnpaidLedgerRows,
  planCardAmortization,
} from './finance';
import type { AppState, CreditCard } from '../types/finance';

const nubankCard: CreditCard = {
  id: 'card-nu',
  name: 'Nubank Ultravioleta',
  brand: 'Mastercard',
  limit: 5000,
  closingDay: 28,
  dueDay: 5,
  defaultAccountId: 'acc-itau',
  color: '#6D28D9',
};

const itauCard: CreditCard = {
  id: 'card-itau',
  name: 'Itaú Platinum',
  brand: 'Visa',
  limit: 3000,
  closingDay: 8,
  dueDay: 15,
  defaultAccountId: 'acc-itau',
  color: '#0F766E',
};

function makeBaseState(): AppState {
  return {
    categories: [
      { id: 'cat-moradia', name: 'Moradia', color: '#0F766E', budget: 2500, kind: 'expense' },
      { id: 'cat-alimentacao', name: 'Alimentação', color: '#D97706', budget: 1200, kind: 'expense' },
      { id: 'cat-educacao', name: 'Educação', color: '#2563EB', budget: 600, kind: 'expense' },
      { id: 'cat-fatura', name: 'Fatura de Cartão', color: '#475569', budget: 0, kind: 'expense' },
      { id: 'cat-salario', name: 'Salário', color: '#16A34A', budget: 0, kind: 'income' },
    ],
    accounts: [
      { id: 'acc-itau', name: 'Conta Itaú', institution: 'Itaú', initialBalance: 2000, color: '#0F766E' },
    ],
    cards: [nubankCard, itauCard],
    transactions: [],
    cardPurchases: [],
    paidInvoices: [],
    alertSettings: { leadDays: 5, dismissedIds: [] },
  };
}

test('createTransactionSeries splits installments across year boundary with exact centavo rounding', () => {
  const entries = createTransactionSeries({
    idPrefix: 'tx-curso',
    kind: 'expense',
    description: 'Curso Online',
    amount: 1000,
    date: '2026-11-30',
    categoryId: 'cat-educacao',
    accountId: 'acc-itau',
    paid: true,
    recurrenceMode: 'installment',
    repeatCount: 3,
    amountIsTotal: true,
  });

  assert.equal(entries.length, 3);
  assert.equal(entries[0].amount, 333.34);
  assert.equal(entries[1].amount, 333.33);
  assert.equal(entries[2].amount, 333.33);
  assert.equal(entries[0].date, '2026-11-30');
  assert.equal(entries[1].date, '2026-12-30');
  assert.equal(entries[2].date, '2027-01-30');
  assert.equal(entries[0].paid, true);
  assert.equal(entries[1].paid, false);
  assert.equal(entries[2].installmentNumber, 3);
  assert.equal(entries[2].installmentTotal, 3);
});

test('computeInvoiceMonth respects card closingDay before and after dueDay', () => {
  // Closing day 28, due day 5 (closes in previous month)
  assert.equal(computeInvoiceMonth('2026-11-20', nubankCard), '2026-12');
  assert.equal(computeInvoiceMonth('2026-11-28', nubankCard), '2027-01');

  // Closing day 8, due day 15 (closes in same month)
  assert.equal(computeInvoiceMonth('2026-12-05', itauCard), '2026-12');
  assert.equal(computeInvoiceMonth('2026-12-09', itauCard), '2027-01');
});

test('credit card purchases reduce limit, generate monthly ledger invoice, and paying restores limit without double counting', () => {
  const state = makeBaseState();
  const purchases = createCardPurchaseSeries({
    idPrefix: 'cp-note',
    card: nubankCard,
    description: 'Notebook',
    amount: 1200,
    purchaseDate: '2026-11-15',
    categoryId: 'cat-educacao',
    recurrenceMode: 'installment',
    installments: 2,
    amountIsTotal: true,
  });
  state.cardPurchases.push(...purchases);

  // Before paying: full 1200 consumes limit
  const metricsBefore = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsBefore.usedLimit, 1200);
  assert.equal(metricsBefore.availableLimit, 3800);

  // December invoice has 600 due on 2026-12-05
  const decInvoice = getCardInvoiceSummary(nubankCard, '2026-12', state.cardPurchases, state.paidInvoices, '2026-12-02');
  assert.equal(decInvoice.total, 600);
  assert.equal(decInvoice.status, 'closed');
  assert.equal(decInvoice.dueDate, '2026-12-05');

  // Monthly ledger includes auto-generated pending invoice
  const ledgerBefore = getMonthLedgerRows(state, '2026-12', '2026-12-02');
  assert.equal(ledgerBefore.length, 1);
  assert.equal(ledgerBefore[0].source, 'card_invoice');
  assert.equal(ledgerBefore[0].amount, 600);

  // Account balance: realized is still 2000, projected reserves 600 -> 1400
  const accBefore = getAccountBalances(state.accounts[0], state, '2026-12', '2026-12-02');
  assert.equal(accBefore.realizedBalance, 2000);
  assert.equal(accBefore.projectedBalance, 1400);

  // Pay December invoice
  state.transactions.push({
    id: 'tx-pay-nu-dec',
    kind: 'invoice_payment',
    description: 'Fatura Nubank Ultravioleta',
    amount: 600,
    date: '2026-12-05',
    categoryId: 'cat-fatura',
    accountId: 'acc-itau',
    paid: true,
    paidAt: '2026-12-02',
    recurrenceMode: 'single',
    linkedCardId: 'card-nu',
    linkedInvoiceMonth: '2026-12',
  });
  state.paidInvoices.push({
    id: 'pi-1',
    cardId: 'card-nu',
    invoiceMonth: '2026-12',
    amount: 600,
    paidAt: '2026-12-02',
    accountId: 'acc-itau',
    transactionId: 'tx-pay-nu-dec',
  });

  // After paying: used limit drops to 600 (Jan installment), available limit restored to 4400
  const metricsAfter = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsAfter.usedLimit, 600);
  assert.equal(metricsAfter.availableLimit, 4400);

  // Ledger still has exactly 1 row (paid transaction, no duplicate auto-invoice)
  const ledgerAfter = getMonthLedgerRows(state, '2026-12', '2026-12-02');
  assert.equal(ledgerAfter.length, 1);
  assert.equal(ledgerAfter[0].source, 'transaction');
  assert.equal(ledgerAfter[0].paid, true);

  // Account realized balance dropped to 1400 and matches projected balance
  const accAfter = getAccountBalances(state.accounts[0], state, '2026-12', '2026-12-02');
  assert.equal(accAfter.realizedBalance, 1400);
  assert.equal(accAfter.projectedBalance, 1400);
});

test('getDueDateAlerts detects overdue bills, imminent card invoices, and insufficient checking balance', () => {
  const state = makeBaseState();
  state.accounts[0].initialBalance = 500;
  state.transactions.push({
    id: 'tx-overdue',
    kind: 'expense',
    description: 'Internet Fibra',
    amount: 150,
    date: '2026-12-01',
    categoryId: 'cat-moradia',
    accountId: 'acc-itau',
    paid: false,
    recurrenceMode: 'fixed',
  });
  state.cardPurchases.push({
    id: 'cp-1',
    cardId: 'card-nu',
    description: 'Supermercado',
    amount: 800,
    totalPurchaseAmount: 800,
    purchaseDate: '2026-11-20',
    invoiceMonth: '2026-12',
    categoryId: 'cat-alimentacao',
    recurrenceMode: 'single',
  });

  const alerts = getDueDateAlerts(state, '2026-12-02');
  assert.ok(alerts.some((a) => a.severity === 'overdue' && a.targetId === 'tx-overdue'));
  assert.ok(alerts.some((a) => a.severity === 'soon' && a.actionType === 'pay_invoice'));
  // 150 + 800 = 950 needed in 7 days vs 500 balance -> insufficient balance warning
  assert.ok(alerts.some((a) => a.severity === 'warning' && a.actionType === 'view_account'));
});

test('cash flow, daily balance, category breakdown (competencia vs caixa), and future commitments compute accurately', () => {
  const state = makeBaseState();
  state.transactions.push(
    {
      id: 'tx-sal',
      kind: 'income',
      description: 'Salário',
      amount: 5000,
      date: '2026-12-05',
      categoryId: 'cat-salario',
      accountId: 'acc-itau',
      paid: false,
      recurrenceMode: 'fixed',
    },
    {
      id: 'tx-rent',
      kind: 'expense',
      description: 'Aluguel',
      amount: 1800,
      date: '2026-12-10',
      categoryId: 'cat-moradia',
      accountId: 'acc-itau',
      paid: false,
      recurrenceMode: 'fixed',
    },
  );
  state.cardPurchases.push({
    id: 'cp-food',
    cardId: 'card-nu',
    description: 'Mercado Mensal',
    amount: 700,
    totalPurchaseAmount: 700,
    purchaseDate: '2026-11-18',
    invoiceMonth: '2026-12',
    categoryId: 'cat-alimentacao',
    recurrenceMode: 'single',
  });

  const cashFlow = getMonthlyCashFlowSeries(state, '2026-12', '2026-12-02', 0, 1);
  assert.equal(cashFlow[0].incomes, 5000);
  assert.equal(cashFlow[0].directExpenses, 1800);
  assert.equal(cashFlow[0].cardInvoices, 700);
  assert.equal(cashFlow[0].net, 2500);

  const compCategories = getCategoryBreakdown(state, '2026-12', '2026-12-02', 'competencia');
  assert.equal(compCategories.find((c) => c.categoryId === 'cat-alimentacao')?.amount, 700);
  assert.equal(compCategories.find((c) => c.categoryId === 'cat-fatura'), undefined);

  const caixaCategories = getCategoryBreakdown(state, '2026-12', '2026-12-02', 'caixa');
  assert.equal(caixaCategories.find((c) => c.categoryId === 'cat-fatura')?.amount, 700);

  const daily = getDailyBalanceSeries(state, '2026-12', '2026-12-02');
  assert.equal(daily.length, 31);
  // Initial 2000; day 5: +5000 -700 (Nu invoice due day 5) = 6300; day 10: -1800 = 4500
  assert.equal(daily[4].balance, 6300);
  assert.equal(daily[9].balance, 4500);

  const commitments = getFutureCommitments(state, '2026-12', 2);
  assert.equal(commitments[0].fixedBills, 1800);
});

test('advance-paid future invoices show R$ 0,00 remaining and new 10x purchases immediately reduce available limit', () => {
  const state = makeBaseState();
  // Initial 3x R$ 300 purchase across 2027-01, 2027-02, 2027-03 (R$ 100/month)
  const initialPurchases = createCardPurchaseSeries({
    idPrefix: 'cp-init',
    card: nubankCard,
    description: 'Compra Anterior',
    amount: 300,
    purchaseDate: '2026-12-01', // >= closingDay 28? No, day 1 < 28, closing 28 due 5 -> 2027-01
    categoryId: 'cat-alimentacao',
    recurrenceMode: 'installment',
    installments: 3,
    amountIsTotal: true,
  });
  state.cardPurchases.push(...initialPurchases);

  assert.equal(initialPurchases[0].invoiceMonth, '2027-01');
  assert.equal(initialPurchases[2].invoiceMonth, '2027-03');
  assert.equal(getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices).usedLimit, 300);

  // Pay 2027-01, 2027-02, and 2027-03 in advance
  for (const mk of ['2027-01', '2027-02', '2027-03']) {
    state.paidInvoices.push({
      id: `pi-${mk}`,
      cardId: nubankCard.id,
      invoiceMonth: mk,
      amount: 100,
      paidAt: '2026-12-07',
      accountId: 'acc-itau',
      transactionId: `tx-${mk}`,
    });
  }

  // All 3 months should now show R$ 0,00 remaining and status 'paid', with full limit restored
  const metricsPaid = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsPaid.usedLimit, 0);
  assert.equal(metricsPaid.availableLimit, 5000);

  const janPaid = getCardInvoiceSummary(nubankCard, '2027-01', state.cardPurchases, state.paidInvoices, '2026-12-07');
  assert.equal(janPaid.total, 0);
  assert.equal(janPaid.itemsTotal, 100);
  assert.equal(janPaid.paidAmount, 100);
  assert.equal(janPaid.status, 'paid');

  const commitmentsPaid = getFutureCommitments(state, '2027-01', 3);
  assert.equal(commitmentsPaid[0].cardInstallments, 0);
  assert.equal(commitmentsPaid[1].cardInstallments, 0);
  assert.equal(commitmentsPaid[2].cardInstallments, 0);

  // Now launch a new R$ 590,00 purchase split into 10x (R$ 59,00/month starting 2027-01)
  const newPurchase = createCardPurchaseSeries({
    idPrefix: 'cp-590',
    card: nubankCard,
    description: 'Nova Compra 10x',
    amount: 590,
    purchaseDate: '2026-12-07',
    categoryId: 'cat-educacao',
    recurrenceMode: 'installment',
    installments: 10,
    amountIsTotal: true,
  });
  state.cardPurchases.push(...newPurchase);

  // Available limit MUST drop immediately by R$ 590,00 even though 2027-01..03 were paid in advance
  const metricsAfter590 = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsAfter590.usedLimit, 590);
  assert.equal(metricsAfter590.availableLimit, 4410);

  // 2027-01 invoice should show only the R$ 59,00 unpaid balance (not R$ 159 and not R$ 0)
  const janAfter590 = getCardInvoiceSummary(nubankCard, '2027-01', state.cardPurchases, state.paidInvoices, '2026-12-07');
  assert.equal(janAfter590.total, 59);
  assert.equal(janAfter590.itemsTotal, 159);
  assert.equal(janAfter590.paidAmount, 100);
  assert.equal(janAfter590.status, 'open');

  // Paying the remaining R$ 59,00 settles 2027-01 back to R$ 0,00 and restores R$ 59,00 limit
  state.paidInvoices.push({
    id: 'pi-2027-01-rem',
    cardId: nubankCard.id,
    invoiceMonth: '2027-01',
    amount: 59,
    paidAt: '2026-12-07',
    accountId: 'acc-itau',
    transactionId: 'tx-2027-01-rem',
  });

  const janResettled = getCardInvoiceSummary(nubankCard, '2027-01', state.cardPurchases, state.paidInvoices, '2026-12-07');
  assert.equal(janResettled.total, 0);
  assert.equal(janResettled.paidAmount, 159);
  assert.equal(janResettled.status, 'paid');

  const metricsResettled = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsResettled.usedLimit, 531);
  assert.equal(metricsResettled.availableLimit, 4469);
});

test('getPriorUnpaidLedgerRows surfaces unpaid expenses and invoices from prior months without duplicating current month', () => {
  const state = makeBaseState();
  state.transactions.push(
    {
      id: 'tx-nov-copel',
      kind: 'expense',
      description: 'Copel',
      amount: 590,
      date: '2026-11-20',
      categoryId: 'cat-moradia',
      accountId: 'acc-itau',
      paid: false,
      recurrenceMode: 'fixed',
    },
    {
      id: 'tx-nov-paid',
      kind: 'expense',
      description: 'Conta Paga Nov',
      amount: 100,
      date: '2026-11-10',
      categoryId: 'cat-moradia',
      accountId: 'acc-itau',
      paid: true,
      paidAt: '2026-11-10',
      recurrenceMode: 'single',
    },
    {
      id: 'tx-nov-income',
      kind: 'income',
      description: 'Receita Aberta Nov',
      amount: 500,
      date: '2026-11-05',
      categoryId: 'cat-salario',
      accountId: 'acc-itau',
      paid: false,
      recurrenceMode: 'single',
    },
    {
      id: 'tx-dec-copel',
      kind: 'expense',
      description: 'Copel',
      amount: 590,
      date: '2026-12-04',
      categoryId: 'cat-moradia',
      accountId: 'acc-itau',
      paid: false,
      recurrenceMode: 'fixed',
    },
  );
  state.cardPurchases.push({
    id: 'cp-nov',
    cardId: nubankCard.id,
    description: 'Farmácia Out',
    amount: 120,
    totalPurchaseAmount: 120,
    purchaseDate: '2026-10-15',
    invoiceMonth: '2026-11',
    categoryId: 'cat-alimentacao',
    recurrenceMode: 'single',
  });

  const prior = getPriorUnpaidLedgerRows(state, '2026-12', '2026-12-10');
  assert.equal(prior.length, 2);
  // Oldest first: Nov card invoice due 2026-11-05, then Nov Copel due 2026-11-20
  assert.equal(prior[0].source, 'card_invoice');
  assert.equal(prior[0].invoiceMonth, '2026-11');
  assert.equal(prior[0].amount, 120);
  assert.equal(prior[1].id, 'tx-nov-copel');
  assert.equal(prior[1].amount, 590);

  // When range starts in 2026-11, Nov items are not returned as "prior"
  const priorBeforeNov = getPriorUnpaidLedgerRows(state, '2026-11', '2026-12-10');
  assert.equal(priorBeforeNov.length, 0);

  // Global search across all months returns newest-first (Dec before Nov)
  const all = getAllLedgerRows(state, '2026-12-10');
  assert.equal(all[0].id, 'tx-dec-copel');
  assert.ok(all.some((r) => r.id === 'tx-nov-copel'));
  assert.ok(all.some((r) => r.source === 'card_invoice' && r.invoiceMonth === '2026-11'));
});

test('partial and advance card invoice payments carry forward only the remaining balance with zero double counting', () => {
  const state = makeBaseState();
  state.accounts[0].initialBalance = 3000;

  // R$ 1.000,00 in purchases on Nubank due in 2027-01 (dueDate 2027-01-05)
  state.cardPurchases.push(
    {
      id: 'cp-a',
      cardId: nubankCard.id,
      description: 'Supermercado',
      amount: 400,
      totalPurchaseAmount: 400,
      purchaseDate: '2026-12-05',
      invoiceMonth: '2027-01',
      categoryId: 'cat-alimentacao',
      recurrenceMode: 'single',
    },
    {
      id: 'cp-b',
      cardId: nubankCard.id,
      description: 'Curso',
      amount: 600,
      totalPurchaseAmount: 600,
      purchaseDate: '2026-12-08',
      invoiceMonth: '2027-01',
      categoryId: 'cat-educacao',
      recurrenceMode: 'installment',
      installmentNumber: 1,
      installmentTotal: 1,
    },
  );

  // User makes a partial advance payment of R$ 350,00 on 2026-12-14 (before closing & due date)
  state.transactions.push({
    id: 'tx-partial-1',
    kind: 'invoice_payment',
    description: 'Fatura Nubank Ultravioleta (Parcial)',
    amount: 350,
    date: '2026-12-14',
    categoryId: 'cat-fatura',
    accountId: 'acc-itau',
    paid: true,
    paidAt: '2026-12-14',
    recurrenceMode: 'single',
    linkedCardId: nubankCard.id,
    linkedInvoiceMonth: '2027-01',
  });
  state.paidInvoices.push({
    id: 'pi-partial-1',
    cardId: nubankCard.id,
    invoiceMonth: '2027-01',
    amount: 350,
    paidAt: '2026-12-14',
    accountId: 'acc-itau',
    transactionId: 'tx-partial-1',
  });

  // 1. Invoice summary shows ONLY R$ 650,00 remaining (1000 - 350), status still open
  const janSummary = getCardInvoiceSummary(
    nubankCard,
    '2027-01',
    state.cardPurchases,
    state.paidInvoices,
    '2026-12-14',
  );
  assert.equal(janSummary.itemsTotal, 1000);
  assert.equal(janSummary.paidAmount, 350);
  assert.equal(janSummary.total, 650);
  assert.equal(janSummary.status, 'open');
  assert.equal(janSummary.paidRecords.length, 1);

  // 2. Credit card limit immediately freed by R$ 350,00 (used = 650, available = 4350)
  const metricsAfterPartial = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsAfterPartial.usedLimit, 650);
  assert.equal(metricsAfterPartial.availableLimit, 4350);

  // 3. December ledger shows the R$ 350,00 paid debit; January ledger carries ONLY R$ 650,00 remaining
  const decLedger = getMonthLedgerRows(state, '2026-12', '2026-12-14');
  assert.equal(decLedger.length, 1);
  assert.equal(decLedger[0].id, 'tx-partial-1');
  assert.equal(decLedger[0].amount, 350);
  assert.equal(decLedger[0].paid, true);

  const janLedger = getMonthLedgerRows(state, '2027-01', '2026-12-14');
  assert.equal(janLedger.length, 1);
  assert.equal(janLedger[0].source, 'card_invoice');
  assert.equal(janLedger[0].amount, 650);
  assert.equal(janLedger[0].invoiceItemsTotal, 1000);
  assert.equal(janLedger[0].invoicePaidAmount, 350);
  assert.equal(janLedger[0].paid, false);

  // 4. Checking account balances: Dec realized = 2650; Jan projected = 3000 - 350 - 650 = 2000
  const accDec = getAccountBalances(state.accounts[0], state, '2026-12', '2026-12-14');
  assert.equal(accDec.realizedBalance, 2650);
  assert.equal(accDec.projectedBalance, 2650);

  const accJan = getAccountBalances(state.accounts[0], state, '2027-01', '2026-12-14');
  assert.equal(accJan.realizedBalance, 2650);
  assert.equal(accJan.pendingOutflows, 650);
  assert.equal(accJan.projectedBalance, 2000);

  // 5. Due date alerts near 2027-01-05 report ONLY the remaining R$ 650,00
  const alerts = getDueDateAlerts(state, '2027-01-02');
  const invAlert = alerts.find((a) => a.actionType === 'pay_invoice' && a.targetId === nubankCard.id);
  assert.ok(invAlert);
  assert.equal(invAlert.amount, 650);
  assert.ok(invAlert.detail.includes('Saldo restante'));

  // 6. Second payment of R$ 650,00 on 2027-01-05 settles the invoice completely
  state.transactions.push({
    id: 'tx-partial-2',
    kind: 'invoice_payment',
    description: 'Fatura Nubank Ultravioleta (Restante)',
    amount: 650,
    date: '2027-01-05',
    categoryId: 'cat-fatura',
    accountId: 'acc-itau',
    paid: true,
    paidAt: '2027-01-05',
    recurrenceMode: 'single',
    linkedCardId: nubankCard.id,
    linkedInvoiceMonth: '2027-01',
  });
  state.paidInvoices.push({
    id: 'pi-partial-2',
    cardId: nubankCard.id,
    invoiceMonth: '2027-01',
    amount: 650,
    paidAt: '2027-01-05',
    accountId: 'acc-itau',
    transactionId: 'tx-partial-2',
  });

  const janSettled = getCardInvoiceSummary(
    nubankCard,
    '2027-01',
    state.cardPurchases,
    state.paidInvoices,
    '2027-01-05',
  );
  assert.equal(janSettled.total, 0);
  assert.equal(janSettled.paidAmount, 1000);
  assert.equal(janSettled.status, 'paid');
  assert.equal(janSettled.paidRecords.length, 2);

  // Jan ledger now has only the settled R$ 650,00 transaction (no pending auto-invoice)
  const janLedgerSettled = getMonthLedgerRows(state, '2027-01', '2027-01-05');
  assert.equal(janLedgerSettled.length, 1);
  assert.equal(janLedgerSettled[0].id, 'tx-partial-2');
  assert.equal(janLedgerSettled[0].amount, 650);
  assert.equal(janLedgerSettled[0].paid, true);

  const metricsFinal = getCardMetrics(nubankCard, state.cardPurchases, state.paidInvoices);
  assert.equal(metricsFinal.usedLimit, 0);
  assert.equal(metricsFinal.availableLimit, 5000);
});

test('planCardAmortization frees limit immediately across future installments (R$ 150) and supports prepaid credit (R$ 19.90 Apple)', () => {
  const state = makeBaseState();
  const tightCard: CreditCard = {
    ...nubankCard,
    id: 'card-tight',
    limit: 500,
  };
  state.cards = [tightCard];

  // User owes R$ 500 split in 5x R$ 100 (Jan..May 2027) -> available limit is R$ 0
  const purchases = createCardPurchaseSeries({
    idPrefix: 'cp-500',
    card: tightCard,
    description: 'Compra Parcelada',
    amount: 500,
    purchaseDate: '2026-12-05',
    categoryId: 'cat-educacao',
    recurrenceMode: 'installment',
    installments: 5,
    amountIsTotal: true,
  });
  state.cardPurchases.push(...purchases);

  const m0 = getCardMetrics(tightCard, state.cardPurchases, state.paidInvoices);
  assert.equal(m0.usedLimit, 500);
  assert.equal(m0.availableLimit, 0);

  // User amortizes R$ 150,00 directly on the card -> Jan (100) paid off + Feb (50) reduced to 50
  const steps150 = planCardAmortization(
    tightCard,
    150,
    '2026-12-14',
    state.cardPurchases,
    state.paidInvoices,
    '2026-12-14',
  );
  assert.equal(steps150.length, 2);
  assert.equal(steps150[0].invoiceMonth, '2027-01');
  assert.equal(steps150[0].appliedAmount, 100);
  assert.equal(steps150[0].newRemaining, 0);
  assert.equal(steps150[1].invoiceMonth, '2027-02');
  assert.equal(steps150[1].appliedAmount, 50);
  assert.equal(steps150[1].newRemaining, 50);

  for (const [idx, s] of steps150.entries()) {
    state.paidInvoices.push({
      id: `pi-amort-${idx}`,
      cardId: tightCard.id,
      invoiceMonth: s.invoiceMonth,
      amount: s.appliedAmount,
      paidAt: '2026-12-14',
      accountId: 'acc-itau',
      transactionId: 'tx-amort-150',
    });
  }

  // Immediately frees R$ 150,00 of credit limit
  const m1 = getCardMetrics(tightCard, state.cardPurchases, state.paidInvoices);
  assert.equal(m1.usedLimit, 350);
  assert.equal(m1.availableLimit, 150);

  // Scenario 2: Card with R$ 0 used -> user prepays R$ 19,90 for an upcoming Apple charge
  const emptyCardState = makeBaseState();
  emptyCardState.cards = [tightCard];
  const stepsApple = planCardAmortization(
    tightCard,
    19.9,
    '2026-12-14',
    emptyCardState.cardPurchases,
    emptyCardState.paidInvoices,
    '2026-12-14',
  );
  assert.equal(stepsApple.length, 1);
  assert.equal(stepsApple[0].invoiceMonth, '2027-01');
  assert.equal(stepsApple[0].appliedAmount, 19.9);
  assert.equal(stepsApple[0].isPrepaidCredit, true);

  emptyCardState.paidInvoices.push({
    id: 'pi-apple',
    cardId: tightCard.id,
    invoiceMonth: '2027-01',
    amount: 19.9,
    paidAt: '2026-12-14',
    accountId: 'acc-itau',
    transactionId: 'tx-apple',
  });

  // Available limit includes the R$ 19,90 prepaid credit
  const mPrepaid = getCardMetrics(tightCard, emptyCardState.cardPurchases, emptyCardState.paidInvoices);
  assert.equal(mPrepaid.prepaidCredit, 19.9);
  assert.equal(mPrepaid.availableLimit, 519.9);

  // When Apple R$ 19,90 purchase lands in 2027-01, invoice is already covered (R$ 0 remaining)
  emptyCardState.cardPurchases.push({
    id: 'cp-apple',
    cardId: tightCard.id,
    description: 'Apple iCloud',
    amount: 19.9,
    totalPurchaseAmount: 19.9,
    purchaseDate: '2026-12-14',
    invoiceMonth: '2027-01',
    categoryId: 'cat-educacao',
    recurrenceMode: 'single',
  });
  const janApple = getCardInvoiceSummary(
    tightCard,
    '2027-01',
    emptyCardState.cardPurchases,
    emptyCardState.paidInvoices,
    '2026-12-14',
  );
  assert.equal(janApple.total, 0);
  assert.equal(janApple.prepaidCredit, 0);
  assert.equal(janApple.status, 'paid');
});




