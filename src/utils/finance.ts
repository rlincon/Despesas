import type {
  AccountBalances,
  AppState,
  BankAccount,
  CardAmortizationStep,
  CardInvoiceSummary,
  CardMetrics,
  CardPurchase,
  CategoryBreakdownItem,
  CreditCard,
  DailyBalancePoint,
  FutureCommitmentPoint,
  InvoiceStatus,
  MonthLedgerRow,
  MonthlyCashFlowPoint,
  PaidInvoice,
  RecurrenceMode,
  SmartAlert,
  Transaction,
  TransactionKind,
} from '../types/finance';
import {
  addMonthsToDate,
  addMonthsToMonthKey,
  buildClampedDate,
  daysBetweenISO,
  daysInMonth,
  formatBRL,
  formatMonthShort,
  formatShortDate,
  getMonthKeyFromDate,
  parseMonthKey,
  roundCents,
  splitIntoInstallments,
} from './format';

export const INVOICE_CATEGORY_ID = 'cat-fatura';

/**
 * Determines which invoice due-month (YYYY-MM) a credit card purchase belongs to,
 * based on the card's closing day and due day.
 */
export function computeInvoiceMonth(purchaseDate: string, card: Pick<CreditCard, 'closingDay' | 'dueDay'>): string {
  const purchaseMonth = getMonthKeyFromDate(purchaseDate);
  const purchaseDay = Number(purchaseDate.slice(8, 10));

  if (card.closingDay > card.dueDay) {
    // Example: closes day 28 of M-1, due day 5 of M
    return purchaseDay < card.closingDay
      ? addMonthsToMonthKey(purchaseMonth, 1)
      : addMonthsToMonthKey(purchaseMonth, 2);
  }

  // Example: closes day 8 of M, due day 15 of M
  return purchaseDay < card.closingDay
    ? purchaseMonth
    : addMonthsToMonthKey(purchaseMonth, 1);
}

export function getInvoiceDates(
  invoiceMonth: string,
  card: Pick<CreditCard, 'closingDay' | 'dueDay'>,
): { closingDate: string; dueDate: string } {
  const dueDate = buildClampedDate(invoiceMonth, card.dueDay);
  const closingMonth = card.closingDay > card.dueDay
    ? addMonthsToMonthKey(invoiceMonth, -1)
    : invoiceMonth;
  const closingDate = buildClampedDate(closingMonth, card.closingDay);
  return { closingDate, dueDate };
}

export interface CreateTransactionInput {
  idPrefix: string;
  kind: Exclude<TransactionKind, 'invoice_payment'>;
  description: string;
  amount: number; // total amount when installmentSplit='total', or per-occurrence amount when 'per_installment' or fixed/single
  date: string; // YYYY-MM-DD
  categoryId: string;
  accountId: string;
  destinationAccountId?: string;
  paid: boolean;
  recurrenceMode: RecurrenceMode;
  repeatCount: number; // 1 for single, >=2 for installment/fixed
  amountIsTotal?: boolean; // true = divide amount across installments
  notes?: string;
}

export function createTransactionSeries(input: CreateTransactionInput): Transaction[] {
  const count = input.recurrenceMode === 'single' ? 1 : Math.max(2, Math.min(60, Math.floor(input.repeatCount)));
  const seriesId = count > 1 ? `ser-${input.idPrefix}` : undefined;

  const amounts =
    input.recurrenceMode === 'installment' && input.amountIsTotal
      ? splitIntoInstallments(input.amount, count)
      : Array.from({ length: count }, () => roundCents(input.amount));

  return amounts.map((itemAmount, index) => {
    const itemDate = index === 0 ? input.date : addMonthsToDate(input.date, index);
    const isPaid = index === 0 ? input.paid : false;
    return {
      id: count > 1 ? `${input.idPrefix}-${index + 1}` : input.idPrefix,
      kind: input.kind,
      description: input.description.trim(),
      amount: itemAmount,
      date: itemDate,
      categoryId: input.categoryId,
      accountId: input.accountId,
      destinationAccountId: input.destinationAccountId,
      paid: isPaid,
      paidAt: isPaid ? itemDate : undefined,
      recurrenceMode: input.recurrenceMode,
      seriesId,
      installmentNumber: count > 1 ? index + 1 : undefined,
      installmentTotal: count > 1 ? count : undefined,
      notes: input.notes?.trim() || undefined,
    };
  });
}

export interface CreateCardPurchaseInput {
  idPrefix: string;
  card: CreditCard;
  description: string;
  amount: number; // total purchase amount when amountIsTotal !== false
  purchaseDate: string;
  categoryId: string;
  recurrenceMode: RecurrenceMode;
  installments: number;
  amountIsTotal?: boolean;
  notes?: string;
}

export function createCardPurchaseSeries(input: CreateCardPurchaseInput): CardPurchase[] {
  const count = input.recurrenceMode === 'single' ? 1 : Math.max(2, Math.min(36, Math.floor(input.installments)));
  const firstInvoiceMonth = computeInvoiceMonth(input.purchaseDate, input.card);
  const seriesId = count > 1 ? `cser-${input.idPrefix}` : undefined;

  const splitTotal = input.recurrenceMode === 'installment' && input.amountIsTotal !== false;
  const amounts = splitTotal
    ? splitIntoInstallments(input.amount, count)
    : Array.from({ length: count }, () => roundCents(input.amount));

  const totalPurchaseAmount = roundCents(amounts.reduce((acc, v) => acc + v, 0));

  return amounts.map((partAmount, index) => ({
    id: count > 1 ? `${input.idPrefix}-${index + 1}` : input.idPrefix,
    cardId: input.card.id,
    description: input.description.trim(),
    amount: partAmount,
    totalPurchaseAmount,
    purchaseDate: input.purchaseDate,
    invoiceMonth: addMonthsToMonthKey(firstInvoiceMonth, index),
    categoryId: input.categoryId,
    recurrenceMode: input.recurrenceMode,
    seriesId,
    installmentNumber: count > 1 ? index + 1 : undefined,
    installmentTotal: count > 1 ? count : undefined,
    notes: input.notes?.trim() || undefined,
  }));
}

export function getCardInvoiceSummary(
  card: CreditCard,
  invoiceMonth: string,
  cardPurchases: CardPurchase[],
  paidInvoices: PaidInvoice[],
  referenceDate: string,
): CardInvoiceSummary {
  const { closingDate, dueDate } = getInvoiceDates(invoiceMonth, card);
  const items = cardPurchases
    .filter((p) => p.cardId === card.id && p.invoiceMonth === invoiceMonth)
    .sort((a, b) => a.purchaseDate.localeCompare(b.purchaseDate));

  const itemsTotal = roundCents(items.reduce((acc, item) => acc + item.amount, 0));
  const matchingPaid = paidInvoices
    .filter((inv) => inv.cardId === card.id && inv.invoiceMonth === invoiceMonth)
    .sort((a, b) => {
      const dateDiff = b.paidAt.localeCompare(a.paidAt);
      if (dateDiff !== 0) return dateDiff;
      return b.id.localeCompare(a.id);
    });
  const paidAmount = roundCents(matchingPaid.reduce((acc, inv) => acc + inv.amount, 0));
  const paidRecord = matchingPaid[0];
  const remainingTotal = Math.max(0, roundCents(itemsTotal - paidAmount));
  const prepaidCredit = Math.max(0, roundCents(paidAmount - itemsTotal));

  let status: InvoiceStatus = 'empty';
  if (remainingTotal > 0) {
    if (referenceDate > dueDate) {
      status = 'overdue';
    } else if (referenceDate >= closingDate) {
      status = 'closed';
    } else {
      status = 'open';
    }
  } else if (paidAmount > 0) {
    status = 'paid';
  }

  return {
    cardId: card.id,
    cardName: card.name,
    invoiceMonth,
    closingDate,
    dueDate,
    total: remainingTotal,
    itemsTotal,
    paidAmount,
    prepaidCredit,
    items,
    status,
    paidRecord,
    paidRecords: matchingPaid,
    defaultAccountId: card.defaultAccountId,
  };
}

export function getCardMetrics(
  card: CreditCard,
  cardPurchases: CardPurchase[],
  paidInvoices: PaidInvoice[],
): CardMetrics {
  const purchasesByMonth = new Map<string, number>();
  for (const p of cardPurchases) {
    if (p.cardId !== card.id) continue;
    purchasesByMonth.set(
      p.invoiceMonth,
      roundCents((purchasesByMonth.get(p.invoiceMonth) ?? 0) + p.amount),
    );
  }

  const paidByMonth = new Map<string, number>();
  for (const inv of paidInvoices) {
    if (inv.cardId !== card.id) continue;
    paidByMonth.set(
      inv.invoiceMonth,
      roundCents((paidByMonth.get(inv.invoiceMonth) ?? 0) + inv.amount),
    );
  }

  const allMonths = new Set<string>([...purchasesByMonth.keys(), ...paidByMonth.keys()]);
  let usedLimit = 0;
  let prepaidCredit = 0;

  for (const month of allMonths) {
    const monthPurchases = purchasesByMonth.get(month) ?? 0;
    const monthPaid = paidByMonth.get(month) ?? 0;
    const net = roundCents(monthPurchases - monthPaid);
    if (net > 0) {
      usedLimit = roundCents(usedLimit + net);
    } else if (net < 0) {
      prepaidCredit = roundCents(prepaidCredit + Math.abs(net));
    }
  }

  const availableLimit = roundCents(card.limit - usedLimit + prepaidCredit);
  const utilizationPercent =
    card.limit > 0 ? Math.min(100, Math.round((usedLimit / card.limit) * 1000) / 10) : 0;

  return {
    cardId: card.id,
    limit: card.limit,
    usedLimit,
    prepaidCredit,
    availableLimit,
    utilizationPercent,
  };
}

/**
 * Plans how an arbitrary partial/advance card payment (`amount`) will be applied across the card's
 * unpaid invoices:
 * - If `targetInvoiceMonth` is specified, applies the entire amount to that invoice (any excess becomes
 *   prepaid credit on that invoice for upcoming purchases).
 * - Otherwise, allocates chronologically (oldest unpaid invoice first) across all open invoices, and
 *   puts any remaining excess as prepaid credit on the active billing cycle (`computeInvoiceMonth(paidAt, card)`).
 */
export function planCardAmortization(
  card: CreditCard,
  amount: number,
  paidAt: string,
  cardPurchases: CardPurchase[],
  paidInvoices: PaidInvoice[],
  referenceDate: string,
  targetInvoiceMonth?: string,
): CardAmortizationStep[] {
  const cleanAmount = roundCents(amount);
  if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) return [];

  if (targetInvoiceMonth) {
    const summary = getCardInvoiceSummary(
      card,
      targetInvoiceMonth,
      cardPurchases,
      paidInvoices,
      referenceDate,
    );
    const newRemaining = Math.max(0, roundCents(summary.total - cleanAmount));
    return [
      {
        invoiceMonth: targetInvoiceMonth,
        previousRemaining: summary.total,
        appliedAmount: cleanAmount,
        newRemaining,
        isPrepaidCredit: cleanAmount > summary.total,
      },
    ];
  }

  const monthSet = new Set<string>();
  for (const p of cardPurchases) {
    if (p.cardId === card.id && /^\d{4}-\d{2}$/.test(p.invoiceMonth)) {
      monthSet.add(p.invoiceMonth);
    }
  }

  const sortedMonths = Array.from(monthSet).sort((a, b) => a.localeCompare(b));
  const steps: CardAmortizationStep[] = [];
  let left = cleanAmount;

  for (const mk of sortedMonths) {
    if (left <= 0) break;
    const summary = getCardInvoiceSummary(card, mk, cardPurchases, paidInvoices, referenceDate);
    if (summary.total <= 0) continue;

    const take = roundCents(Math.min(left, summary.total));
    steps.push({
      invoiceMonth: mk,
      previousRemaining: summary.total,
      appliedAmount: take,
      newRemaining: Math.max(0, roundCents(summary.total - take)),
      isPrepaidCredit: false,
    });
    left = roundCents(left - take);
  }

  if (left > 0) {
    const creditMonth = computeInvoiceMonth(paidAt, card);
    const existingStep = steps.find((s) => s.invoiceMonth === creditMonth);
    if (existingStep) {
      existingStep.appliedAmount = roundCents(existingStep.appliedAmount + left);
      existingStep.newRemaining = 0;
      existingStep.isPrepaidCredit = true;
    } else {
      steps.push({
        invoiceMonth: creditMonth,
        previousRemaining: 0,
        appliedAmount: left,
        newRemaining: 0,
        isPrepaidCredit: true,
      });
    }
  }

  return steps;
}

/**
 * Returns the unified monthly ledger for bank reconciliation:
 * - All checking account transactions in `monthKey` (incomes, direct expenses, transfers, paid card invoice payments)
 * - Auto-generated pending card invoice rows for cards that have unpaid purchases due in `monthKey`
 * Guaranteed zero double-counting: once an invoice is paid, it appears only as the settled `invoice_payment` transaction.
 */
export function getMonthLedgerRows(
  state: AppState,
  monthKey: string,
  referenceDate: string,
): MonthLedgerRow[] {
  const rows: MonthLedgerRow[] = [];

  for (const tx of state.transactions) {
    if (getMonthKeyFromDate(tx.date) !== monthKey) continue;
    rows.push({
      id: tx.id,
      source: 'transaction',
      kind: tx.kind,
      description: tx.description,
      amount: tx.amount,
      date: tx.date,
      categoryId: tx.categoryId,
      accountId: tx.accountId,
      paid: tx.paid,
      paidAt: tx.paidAt,
      recurrenceMode: tx.recurrenceMode,
      seriesId: tx.seriesId,
      installmentNumber: tx.installmentNumber,
      installmentTotal: tx.installmentTotal,
      cardId: tx.linkedCardId,
      invoiceMonth: tx.linkedInvoiceMonth,
      invoiceStatus: tx.kind === 'invoice_payment' ? 'paid' : undefined,
      transactionRef: tx,
    });
  }

  for (const card of state.cards) {
    const summary = getCardInvoiceSummary(
      card,
      monthKey,
      state.cardPurchases,
      state.paidInvoices,
      referenceDate,
    );

    // If paid, the linked `invoice_payment` transaction is already included above.
    if (summary.status === 'paid' || summary.total <= 0) continue;

    rows.push({
      id: `auto-invoice-${card.id}-${monthKey}`,
      source: 'card_invoice',
      kind: 'invoice_payment',
      description: `Fatura ${card.name}`,
      amount: summary.total,
      date: summary.dueDate,
      categoryId: INVOICE_CATEGORY_ID,
      accountId: card.defaultAccountId,
      paid: false,
      cardId: card.id,
      invoiceMonth: monthKey,
      invoiceItemCount: summary.items.length,
      invoiceItemsTotal: summary.itemsTotal,
      invoicePaidAmount: summary.paidAmount,
      invoiceStatus: summary.status,
    });
  }

  return rows.sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return a.description.localeCompare(b.description);
  });
}

/**
 * Generates an inclusive, chronologically sorted list of YYYY-MM keys
 * between `startMonthKey` and `endMonthKey` (swaps if reversed; capped at `maxMonths`).
 */
export function enumerateMonthKeys(
  startMonthKey: string,
  endMonthKey: string,
  maxMonths = 60,
): string[] {
  const from = startMonthKey <= endMonthKey ? startMonthKey : endMonthKey;
  const to = startMonthKey <= endMonthKey ? endMonthKey : startMonthKey;

  const keys: string[] = [];
  let cursor = from;
  while (cursor <= to && keys.length < maxMonths) {
    keys.push(cursor);
    if (cursor === to) break;
    cursor = addMonthsToMonthKey(cursor, 1);
  }
  return keys;
}

/**
 * Returns the unified ledger across an inclusive range of months (`startMonthKey` .. `endMonthKey`),
 * preserving zero double-counting of card invoices and sorting chronologically (oldest overdue first).
 */
export function getMonthRangeLedgerRows(
  state: AppState,
  startMonthKey: string,
  endMonthKey: string,
  referenceDate: string,
): MonthLedgerRow[] {
  const monthKeys = enumerateMonthKeys(startMonthKey, endMonthKey);
  const combined: MonthLedgerRow[] = [];

  for (const mk of monthKeys) {
    combined.push(...getMonthLedgerRows(state, mk, referenceDate));
  }

  return combined.sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return a.description.localeCompare(b.description);
  });
}

/**
 * Returns all unpaid outflows (direct expenses and unpaid credit card invoices)
 * strictly earlier than `beforeMonthKey` (YYYY-MM), sorted oldest-first so
 * overdue/unpaid bills from previous months are never overlooked.
 */
export function getPriorUnpaidLedgerRows(
  state: AppState,
  beforeMonthKey: string,
  referenceDate: string,
): MonthLedgerRow[] {
  const rows: MonthLedgerRow[] = [];

  for (const tx of state.transactions) {
    if (tx.paid || tx.kind !== 'expense') continue;
    const txMonth = getMonthKeyFromDate(tx.date);
    if (txMonth >= beforeMonthKey) continue;

    rows.push({
      id: tx.id,
      source: 'transaction',
      kind: tx.kind,
      description: tx.description,
      amount: tx.amount,
      date: tx.date,
      categoryId: tx.categoryId,
      accountId: tx.accountId,
      paid: false,
      paidAt: tx.paidAt,
      recurrenceMode: tx.recurrenceMode,
      seriesId: tx.seriesId,
      installmentNumber: tx.installmentNumber,
      installmentTotal: tx.installmentTotal,
      cardId: tx.linkedCardId,
      invoiceMonth: tx.linkedInvoiceMonth,
      transactionRef: tx,
    });
  }

  // Also include any unpaid credit card invoices from months strictly before `beforeMonthKey`
  const priorMonthsByCard = new Map<string, Set<string>>();
  for (const purchase of state.cardPurchases) {
    if (purchase.invoiceMonth >= beforeMonthKey) continue;
    const set = priorMonthsByCard.get(purchase.cardId) ?? new Set<string>();
    set.add(purchase.invoiceMonth);
    priorMonthsByCard.set(purchase.cardId, set);
  }

  for (const card of state.cards) {
    const months = priorMonthsByCard.get(card.id);
    if (!months) continue;

    for (const invMonth of months) {
      const summary = getCardInvoiceSummary(
        card,
        invMonth,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
      );
      if (summary.status === 'paid' || summary.total <= 0) continue;

      rows.push({
        id: `auto-invoice-${card.id}-${invMonth}`,
        source: 'card_invoice',
        kind: 'invoice_payment',
        description: `Fatura ${card.name}`,
        amount: summary.total,
        date: summary.dueDate,
        categoryId: INVOICE_CATEGORY_ID,
        accountId: card.defaultAccountId,
        paid: false,
        cardId: card.id,
        invoiceMonth: invMonth,
        invoiceItemCount: summary.items.length,
        invoiceItemsTotal: summary.itemsTotal,
        invoicePaidAmount: summary.paidAmount,
        invoiceStatus: summary.status,
      });
    }
  }

  return rows.sort((a, b) => {
    const dateDiff = a.date.localeCompare(b.date);
    if (dateDiff !== 0) return dateDiff;
    return a.description.localeCompare(b.description);
  });
}

/**
 * Returns the unified ledger across every month that has transactions or card purchases,
 * preserving zero double-counting of card invoices, sorted newest-first (bank statement order).
 */
export function getAllLedgerRows(
  state: AppState,
  referenceDate: string,
): MonthLedgerRow[] {
  const monthSet = new Set<string>();
  for (const tx of state.transactions) {
    const mk = getMonthKeyFromDate(tx.date);
    if (/^\d{4}-\d{2}$/.test(mk)) monthSet.add(mk);
  }
  for (const purchase of state.cardPurchases) {
    if (/^\d{4}-\d{2}$/.test(purchase.invoiceMonth)) monthSet.add(purchase.invoiceMonth);
  }

  const monthKeys = Array.from(monthSet).sort((a, b) => b.localeCompare(a));
  const combined: MonthLedgerRow[] = [];
  for (const mk of monthKeys) {
    combined.push(...getMonthLedgerRows(state, mk, referenceDate));
  }

  return combined.sort((a, b) => {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return a.description.localeCompare(b.description);
  });
}

/**
 * Computes checking account balances up to the end of `monthKey`:
 * - realizedBalance: initialBalance + settled/paid movements up to end of `monthKey`
 * - projectedBalance: realizedBalance + all pending movements & unpaid card invoices linked to this account up to `monthKey`
 */
export function getAccountBalances(
  account: BankAccount,
  state: AppState,
  monthKey: string,
  referenceDate: string,
): AccountBalances {
  let realized = account.initialBalance;
  let pendingIncomes = 0;
  let pendingOutflows = 0;
  let monthIncomes = 0;
  let monthOutflows = 0;

  for (const tx of state.transactions) {
    const txMonth = getMonthKeyFromDate(tx.date);
    if (txMonth > monthKey) continue;

    const isInMonth = txMonth === monthKey;

    if (tx.kind === 'income' && tx.accountId === account.id) {
      if (isInMonth) monthIncomes += tx.amount;
      if (tx.paid) {
        realized += tx.amount;
      } else {
        pendingIncomes += tx.amount;
      }
    } else if ((tx.kind === 'expense' || tx.kind === 'invoice_payment') && tx.accountId === account.id) {
      if (isInMonth) monthOutflows += tx.amount;
      if (tx.paid) {
        realized -= tx.amount;
      } else {
        pendingOutflows += tx.amount;
      }
    } else if (tx.kind === 'transfer') {
      if (tx.accountId === account.id) {
        if (tx.paid) realized -= tx.amount;
        else pendingOutflows += tx.amount;
      }
      if (tx.destinationAccountId === account.id) {
        if (tx.paid) realized += tx.amount;
        else pendingIncomes += tx.amount;
      }
    }
  }

  // Include unpaid credit card invoices defaulted to this account up to monthKey
  const unpaidInvoiceMonthsByCard = new Map<string, Set<string>>();
  for (const purchase of state.cardPurchases) {
    if (purchase.invoiceMonth > monthKey) continue;
    const set = unpaidInvoiceMonthsByCard.get(purchase.cardId) ?? new Set<string>();
    set.add(purchase.invoiceMonth);
    unpaidInvoiceMonthsByCard.set(purchase.cardId, set);
  }

  for (const card of state.cards) {
    if (card.defaultAccountId !== account.id) continue;
    const months = unpaidInvoiceMonthsByCard.get(card.id);
    if (!months) continue;

    for (const invMonth of months) {
      const summary = getCardInvoiceSummary(
        card,
        invMonth,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
      );
      if (summary.status !== 'paid' && summary.total > 0) {
        pendingOutflows += summary.total;
        if (invMonth === monthKey) {
          monthOutflows += summary.total;
        }
      }
    }
  }

  const realizedBalance = roundCents(realized);
  const projectedBalance = roundCents(realized + pendingIncomes - pendingOutflows);

  return {
    accountId: account.id,
    realizedBalance,
    projectedBalance,
    pendingIncomes: roundCents(pendingIncomes),
    pendingOutflows: roundCents(pendingOutflows),
    monthIncomes: roundCents(monthIncomes),
    monthOutflows: roundCents(monthOutflows),
  };
}

/**
 * Generates smart due-date notifications, insufficient balance alerts, and high credit card limit warnings.
 */
export function getDueDateAlerts(state: AppState, referenceDate: string): SmartAlert[] {
  const leadDays = Math.max(1, state.alertSettings.leadDays || 5);
  const dismissed = new Set(state.alertSettings.dismissedIds);
  const alerts: SmartAlert[] = [];

  // Track upcoming 7-day obligations per checking account for insufficient-balance check
  const upcomingObligationsByAccount = new Map<string, number>();

  // 1. Unpaid checking account expenses
  for (const tx of state.transactions) {
    if (tx.paid || tx.kind !== 'expense') continue;
    const delta = daysBetweenISO(referenceDate, tx.date);

    if (delta <= 7) {
      upcomingObligationsByAccount.set(
        tx.accountId,
        roundCents((upcomingObligationsByAccount.get(tx.accountId) ?? 0) + tx.amount),
      );
    }

    if (delta <= leadDays) {
      const id = `alert-tx-${tx.id}`;
      if (dismissed.has(id)) continue;

      const severity = delta < 0 ? 'overdue' : delta === 0 ? 'today' : 'soon';
      const detail =
        delta < 0
          ? `Venceu há ${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'dia' : 'dias'} (${formatShortDate(tx.date)})`
          : delta === 0
            ? 'Vence hoje — pague para evitar juros e multa'
            : `Vence em ${delta} ${delta === 1 ? 'dia' : 'dias'} (${formatShortDate(tx.date)})`;

      alerts.push({
        id,
        severity,
        title: tx.installmentTotal
          ? `${tx.description} (${tx.installmentNumber}/${tx.installmentTotal})`
          : tx.description,
        detail,
        amount: tx.amount,
        dueDate: tx.date,
        daysDelta: delta,
        actionType: 'pay_transaction',
        targetId: tx.id,
        accountId: tx.accountId,
      });
    }
  }

  // 2. Unpaid credit card invoices
  const invoiceMonthsByCard = new Map<string, Set<string>>();
  for (const p of state.cardPurchases) {
    const set = invoiceMonthsByCard.get(p.cardId) ?? new Set<string>();
    set.add(p.invoiceMonth);
    invoiceMonthsByCard.set(p.cardId, set);
  }

  for (const card of state.cards) {
    const months = invoiceMonthsByCard.get(card.id);
    if (!months) continue;

    for (const invMonth of months) {
      const summary = getCardInvoiceSummary(
        card,
        invMonth,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
      );
      if (summary.status === 'paid' || summary.total <= 0) continue;

      const delta = daysBetweenISO(referenceDate, summary.dueDate);
      if (delta <= 7) {
        upcomingObligationsByAccount.set(
          card.defaultAccountId,
          roundCents((upcomingObligationsByAccount.get(card.defaultAccountId) ?? 0) + summary.total),
        );
      }

      if (delta <= leadDays) {
        const id = `alert-inv-${card.id}-${invMonth}`;
        if (dismissed.has(id)) continue;

        const severity = delta < 0 ? 'overdue' : delta === 0 ? 'today' : 'soon';
        const baseDetail =
          delta < 0
            ? `Fatura vencida há ${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'dia' : 'dias'} (${formatShortDate(summary.dueDate)})`
            : delta === 0
              ? 'Fatura vence hoje — evite encargos rotativos'
              : `Fatura vence em ${delta} ${delta === 1 ? 'dia' : 'dias'} (${formatShortDate(summary.dueDate)})`;
        const detail =
          summary.paidAmount > 0
            ? `${baseDetail} · Saldo restante (${formatBRL(summary.paidAmount)} já pagos)`
            : baseDetail;

        alerts.push({
          id,
          severity,
          title: `Fatura ${card.name}`,
          detail,
          amount: summary.total,
          dueDate: summary.dueDate,
          daysDelta: delta,
          actionType: 'pay_invoice',
          targetId: card.id,
          invoiceMonth: invMonth,
          accountId: card.defaultAccountId,
        });
      }
    }
  }

  // 3. Smart alert: Insufficient balance for bills due in the next 7 days
  const refMonth = getMonthKeyFromDate(referenceDate);
  for (const account of state.accounts) {
    const needed = upcomingObligationsByAccount.get(account.id) ?? 0;
    if (needed <= 0) continue;
    const balances = getAccountBalances(account, state, refMonth, referenceDate);
    if (balances.realizedBalance < needed) {
      const id = `alert-balance-${account.id}-${refMonth}`;
      if (dismissed.has(id)) continue;
      const deficit = roundCents(needed - balances.realizedBalance);
      alerts.push({
        id,
        severity: 'warning',
        title: `Saldo insuficiente em ${account.name}`,
        detail: `Contas dos próximos 7 dias somam ${formatBRL(needed)}, mas o saldo atual é ${formatBRL(balances.realizedBalance)} (faltam ${formatBRL(deficit)})`,
        amount: deficit,
        actionType: 'view_account',
        targetId: account.id,
        accountId: account.id,
      });
    }
  }

  // 4. Smart alert: Credit card utilization >= 80%
  for (const card of state.cards) {
    const metrics = getCardMetrics(card, state.cardPurchases, state.paidInvoices);
    if (metrics.utilizationPercent >= 80) {
      const id = `alert-limit-${card.id}`;
      if (dismissed.has(id)) continue;
      alerts.push({
        id,
        severity: 'warning',
        title: `Limite alto no ${card.name}`,
        detail: `${metrics.utilizationPercent}% do limite comprometido (${formatBRL(metrics.availableLimit)} disponível)`,
        amount: metrics.usedLimit,
        actionType: 'view_card',
        targetId: card.id,
      });
    }
  }

  const orderWeight: Record<SmartAlert['severity'], number> = {
    overdue: 0,
    today: 1,
    warning: 2,
    soon: 3,
  };

  return alerts.sort((a, b) => {
    const wDiff = orderWeight[a.severity] - orderWeight[b.severity];
    if (wDiff !== 0) return wDiff;
    return (a.daysDelta ?? 99) - (b.daysDelta ?? 99);
  });
}

/**
 * 6-month Cash Flow series centered around selected month (3 past/current + 2 future projected months).
 */
export function getMonthlyCashFlowSeries(
  state: AppState,
  selectedMonthKey: string,
  referenceDate: string,
  monthsBefore = 3,
  monthsAfter = 2,
): MonthlyCashFlowPoint[] {
  const currentMonthKey = getMonthKeyFromDate(referenceDate);
  const points: MonthlyCashFlowPoint[] = [];

  for (let offset = -monthsBefore; offset <= monthsAfter; offset++) {
    const mk = addMonthsToMonthKey(selectedMonthKey, offset);
    const ledger = getMonthLedgerRows(state, mk, referenceDate);

    let incomes = 0;
    let directExpenses = 0;
    let cardInvoices = 0;

    for (const row of ledger) {
      if (row.kind === 'income') {
        incomes += row.amount;
      } else if (row.kind === 'expense') {
        directExpenses += row.amount;
      } else if (row.kind === 'invoice_payment') {
        cardInvoices += row.amount;
      }
    }

    const totalOutflows = roundCents(directExpenses + cardInvoices);
    const net = roundCents(incomes - totalOutflows);

    points.push({
      monthKey: mk,
      label: formatMonthShort(mk),
      incomes: roundCents(incomes),
      directExpenses: roundCents(directExpenses),
      cardInvoices: roundCents(cardInvoices),
      totalOutflows,
      net,
      isProjected: mk > currentMonthKey,
    });
  }

  return points;
}

/**
 * Day-by-day cumulative checking account balance curve across the selected month.
 */
export function getDailyBalanceSeries(
  state: AppState,
  monthKey: string,
  referenceDate: string,
): DailyBalancePoint[] {
  const { year, month } = parseMonthKey(monthKey);
  const totalDays = daysInMonth(year, month);
  const prevMonthKey = addMonthsToMonthKey(monthKey, -1);

  // Starting balance = projected/ending balance of all checking accounts at end of previous month
  let runningBalance = roundCents(
    state.accounts.reduce((sum, acc) => {
      const b = getAccountBalances(acc, state, prevMonthKey, referenceDate);
      return sum + b.projectedBalance;
    }, 0),
  );

  const ledger = getMonthLedgerRows(state, monthKey, referenceDate);
  const dailyMap = new Map<number, { inflows: number; outflows: number }>();

  for (const row of ledger) {
    if (row.kind === 'transfer') continue;
    const day = Number(row.date.slice(8, 10));
    const entry = dailyMap.get(day) ?? { inflows: 0, outflows: 0 };
    if (row.kind === 'income') {
      entry.inflows = roundCents(entry.inflows + row.amount);
    } else {
      entry.outflows = roundCents(entry.outflows + row.amount);
    }
    dailyMap.set(day, entry);
  }

  const series: DailyBalancePoint[] = [];
  for (let day = 1; day <= totalDays; day++) {
    const entry = dailyMap.get(day) ?? { inflows: 0, outflows: 0 };
    runningBalance = roundCents(runningBalance + entry.inflows - entry.outflows);
    series.push({
      day,
      date: buildClampedDate(monthKey, day),
      balance: runningBalance,
      inflows: entry.inflows,
      outflows: entry.outflows,
    });
  }

  return series;
}

/**
 * Category spending breakdown:
 * - 'competencia' (default): Real consumption by category (direct account expenses + individual credit card purchases in this invoice month; excludes the consolidated card invoice to prevent double counting).
 * - 'caixa': Actual checking account cash outflows by category (direct account expenses + card invoice total under Fatura de Cartão).
 */
export function getCategoryBreakdown(
  state: AppState,
  monthKey: string,
  referenceDate: string,
  mode: 'competencia' | 'caixa' = 'competencia',
): CategoryBreakdownItem[] {
  const totals = new Map<string, { amount: number; count: number }>();

  if (mode === 'competencia') {
    // 1. Direct checking account expenses (excluding card invoice payments)
    for (const tx of state.transactions) {
      if (tx.kind !== 'expense') continue;
      if (getMonthKeyFromDate(tx.date) !== monthKey) continue;
      const cur = totals.get(tx.categoryId) ?? { amount: 0, count: 0 };
      cur.amount = roundCents(cur.amount + tx.amount);
      cur.count += 1;
      totals.set(tx.categoryId, cur);
    }

    // 2. Individual credit card purchases assigned to this month's invoice
    for (const purchase of state.cardPurchases) {
      if (purchase.invoiceMonth !== monthKey) continue;
      const cur = totals.get(purchase.categoryId) ?? { amount: 0, count: 0 };
      cur.amount = roundCents(cur.amount + purchase.amount);
      cur.count += 1;
      totals.set(purchase.categoryId, cur);
    }
  } else {
    const ledger = getMonthLedgerRows(state, monthKey, referenceDate);
    for (const row of ledger) {
      if (row.kind !== 'expense' && row.kind !== 'invoice_payment') continue;
      const cur = totals.get(row.categoryId) ?? { amount: 0, count: 0 };
      cur.amount = roundCents(cur.amount + row.amount);
      cur.count += 1;
      totals.set(row.categoryId, cur);
    }
  }

  const grandTotal = roundCents(
    Array.from(totals.values()).reduce((acc, item) => acc + item.amount, 0),
  );

  const items: CategoryBreakdownItem[] = [];
  for (const [catId, data] of totals.entries()) {
    const cat = state.categories.find((c) => c.id === catId);
    const budget = cat?.budget ?? 0;
    items.push({
      categoryId: catId,
      name: cat?.name ?? 'Outros',
      color: cat?.color ?? '#64748B',
      amount: data.amount,
      budget,
      sharePercent: grandTotal > 0 ? Math.round((data.amount / grandTotal) * 1000) / 10 : 0,
      budgetPercent: budget > 0 ? Math.round((data.amount / budget) * 1000) / 10 : 0,
      count: data.count,
    });
  }

  return items.sort((a, b) => b.amount - a.amount);
}

export interface CategoryBarItem {
  categoryId: string;
  name: string;
  color: string;
  kind: 'income' | 'expense';
  amount: number;
  sharePercent: number;
  count: number;
}

/**
 * Returns unified income & expense totals grouped by category over `monthKeys`.
 * Uses direct account expenses + individual credit card purchases (never double-counting paid invoices).
 */
export function getCategoryBarBreakdown(
  state: AppState,
  monthKeys: string[],
  kindFilter: 'all' | 'expense' | 'income' = 'all',
): CategoryBarItem[] {
  const monthSet = new Set(monthKeys);
  const totals = new Map<string, { kind: 'income' | 'expense'; amount: number; count: number }>();

  const addEntry = (categoryId: string, kind: 'income' | 'expense', amount: number) => {
    const key = `${kind}:${categoryId}`;
    const cur = totals.get(key) ?? { kind, amount: 0, count: 0 };
    cur.amount = roundCents(cur.amount + amount);
    cur.count += 1;
    totals.set(key, cur);
  };

  if (kindFilter === 'all' || kindFilter === 'income') {
    for (const tx of state.transactions) {
      if (tx.kind !== 'income') continue;
      if (!monthSet.has(getMonthKeyFromDate(tx.date))) continue;
      addEntry(tx.categoryId, 'income', tx.amount);
    }
  }

  if (kindFilter === 'all' || kindFilter === 'expense') {
    for (const tx of state.transactions) {
      if (tx.kind !== 'expense') continue;
      if (!monthSet.has(getMonthKeyFromDate(tx.date))) continue;
      addEntry(tx.categoryId, 'expense', tx.amount);
    }

    for (const purchase of state.cardPurchases) {
      if (!monthSet.has(purchase.invoiceMonth)) continue;
      addEntry(purchase.categoryId, 'expense', purchase.amount);
    }
  }

  const grandTotal = roundCents(
    Array.from(totals.values()).reduce((sum, item) => sum + item.amount, 0),
  );

  const items: CategoryBarItem[] = [];
  for (const [key, data] of totals.entries()) {
    const catId = key.slice(key.indexOf(':') + 1);
    const cat = state.categories.find((c) => c.id === catId);
    items.push({
      categoryId: catId,
      name: cat?.name ?? (data.kind === 'income' ? 'Receitas' : 'Outros'),
      color: cat?.color ?? (data.kind === 'income' ? '#10B981' : '#F43F5E'),
      kind: data.kind,
      amount: data.amount,
      sharePercent: grandTotal > 0 ? Math.round((data.amount / grandTotal) * 1000) / 10 : 0,
      count: data.count,
    });
  }

  return items.sort((a, b) => b.amount - a.amount);
}

/**
 * Calculates committed future monthly obligations (installments + recurring fixed expenses + card installments)
 * over the next `count` months starting at `startMonthKey`.
 */
export function getFutureCommitments(
  state: AppState,
  startMonthKey: string,
  count = 6,
): FutureCommitmentPoint[] {
  const result: FutureCommitmentPoint[] = [];

  for (let i = 0; i < count; i++) {
    const mk = addMonthsToMonthKey(startMonthKey, i);
    let installments = 0;
    let fixedBills = 0;
    let cardInstallments = 0;

    for (const tx of state.transactions) {
      if (tx.kind !== 'expense') continue;
      if (getMonthKeyFromDate(tx.date) !== mk) continue;
      if (tx.recurrenceMode === 'installment') installments += tx.amount;
      else if (tx.recurrenceMode === 'fixed') fixedBills += tx.amount;
    }

    const cardInstallmentsByCard = new Map<string, number>();
    const cardTotalByCard = new Map<string, number>();
    for (const purchase of state.cardPurchases) {
      if (purchase.invoiceMonth !== mk) continue;
      cardTotalByCard.set(
        purchase.cardId,
        roundCents((cardTotalByCard.get(purchase.cardId) ?? 0) + purchase.amount),
      );
      if (purchase.recurrenceMode === 'installment' || purchase.recurrenceMode === 'fixed') {
        cardInstallmentsByCard.set(
          purchase.cardId,
          roundCents((cardInstallmentsByCard.get(purchase.cardId) ?? 0) + purchase.amount),
        );
      }
    }

    const paidByCard = new Map<string, number>();
    for (const inv of state.paidInvoices) {
      if (inv.invoiceMonth !== mk) continue;
      paidByCard.set(inv.cardId, roundCents((paidByCard.get(inv.cardId) ?? 0) + inv.amount));
    }

    for (const [cardId, gross] of cardInstallmentsByCard.entries()) {
      const paid = paidByCard.get(cardId) ?? 0;
      const totalMonthPurchases = cardTotalByCard.get(cardId) ?? gross;
      const remainingInvoice = Math.max(0, roundCents(totalMonthPurchases - paid));
      cardInstallments = roundCents(cardInstallments + Math.min(gross, remainingInvoice));
    }

    result.push({
      monthKey: mk,
      label: formatMonthShort(mk),
      installments: roundCents(installments),
      fixedBills: roundCents(fixedBills),
      cardInstallments: roundCents(cardInstallments),
      total: roundCents(installments + fixedBills + cardInstallments),
    });
  }

  return result;
}
