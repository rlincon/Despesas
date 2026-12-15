import { Fragment, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  CalendarRange,
  Check,
  CreditCard as CreditCardIcon,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AppState, CardInvoiceSummary, MonthLedgerRow, Transaction } from '../types/finance';
import {
  enumerateMonthKeys,
  getAllLedgerRows,
  getCardInvoiceSummary,
  getMonthLedgerRows,
  getMonthRangeLedgerRows,
  getPriorUnpaidLedgerRows,
} from '../utils/finance';
import {
  addMonthsToMonthKey,
  formatBRL,
  formatFullDate,
  formatMonthLong,
  formatMonthShort,
  formatShortDate,
  getMonthKeyFromDate,
  roundCents,
} from '../utils/format';
import type { LaunchMode } from './TransactionModal';

type LedgerFilter = 'all' | 'overdue' | 'pending' | 'paid' | 'income';
type PeriodMode = 'single' | 'range';
type SortOrder = 'desc' | 'asc';
type TypeFilter = 'all' | 'single' | 'installment' | 'fixed' | 'invoice';

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

interface ExpensesViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  onOpenLaunch: (mode: LaunchMode) => void;
  onEditTransaction: (tx: Transaction) => void;
  onTogglePaid: (txId: string) => void;
  onDeleteTransaction: (txId: string, deleteSeries: boolean) => void;
  onOpenPayInvoice: (invoice: CardInvoiceSummary) => void;
  onReopenInvoice: (cardId: string, invoiceMonth: string) => void;
  onGoToCard: (cardId: string) => void;
}

function isRowOverdue(row: MonthLedgerRow, referenceDate: string): boolean {
  if (row.paid || row.kind === 'income') return false;
  if (row.source === 'card_invoice') return row.invoiceStatus === 'overdue';
  return row.date < referenceDate;
}

export function ExpensesView({
  state,
  monthKey,
  referenceDate,
  onOpenLaunch,
  onEditTransaction,
  onTogglePaid,
  onDeleteTransaction,
  onOpenPayInvoice,
  onReopenInvoice,
  onGoToCard,
}: ExpensesViewProps) {
  const [periodMode, setPeriodMode] = useState<PeriodMode>('single');
  const [rangeStartMonth, setRangeStartMonth] = useState<string>(() =>
    addMonthsToMonthKey(monthKey, -1),
  );
  const [rangeEndMonth, setRangeEndMonth] = useState<string>(() => monthKey);

  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [includePriorPending, setIncludePriorPending] = useState(true);
  const [search, setSearch] = useState('');
  const [searchAllMonths, setSearchAllMonths] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<MonthLedgerRow | null>(null);
  const [confirmReopenRow, setConfirmReopenRow] = useState<MonthLedgerRow | null>(null);

  const normalizedRange = useMemo(() => {
    const start = /^\d{4}-\d{2}$/.test(rangeStartMonth) ? rangeStartMonth : monthKey;
    const end = /^\d{4}-\d{2}$/.test(rangeEndMonth) ? rangeEndMonth : monthKey;
    const from = start <= end ? start : end;
    const to = start <= end ? end : start;
    const monthKeys = enumerateMonthKeys(from, to);
    return { from, to, monthKeys };
  }, [rangeStartMonth, rangeEndMonth, monthKey]);

  const activeStartMonth = periodMode === 'single' ? monthKey : normalizedRange.from;
  const isMultiMonth = periodMode === 'range' && normalizedRange.monthKeys.length > 1;

  const periodLabel = useMemo(() => {
    if (periodMode === 'single') return formatMonthLong(monthKey);
    if (normalizedRange.from === normalizedRange.to) {
      return formatMonthLong(normalizedRange.from);
    }
    return `${formatMonthShort(normalizedRange.from)} até ${formatMonthShort(normalizedRange.to)}`;
  }, [periodMode, monthKey, normalizedRange]);

  const allRows = useMemo(() => {
    if (periodMode === 'single') {
      return getMonthLedgerRows(state, monthKey, referenceDate);
    }
    return getMonthRangeLedgerRows(state, normalizedRange.from, normalizedRange.to, referenceDate);
  }, [periodMode, state, monthKey, normalizedRange.from, normalizedRange.to, referenceDate]);

  const allHistoryRows = useMemo(
    () => (searchAllMonths ? getAllLedgerRows(state, referenceDate) : []),
    [searchAllMonths, state, referenceDate],
  );

  const priorUnpaidRows = useMemo(
    () => getPriorUnpaidLedgerRows(state, activeStartMonth, referenceDate),
    [state, activeStartMonth, referenceDate],
  );

  const priorSummary = useMemo(() => {
    let total = 0;
    let overdueTotal = 0;
    let overdueCount = 0;
    for (const r of priorUnpaidRows) {
      total = roundCents(total + r.amount);
      if (isRowOverdue(r, referenceDate)) {
        overdueTotal = roundCents(overdueTotal + r.amount);
        overdueCount += 1;
      }
    }
    return {
      count: priorUnpaidRows.length,
      total,
      overdueCount,
      overdueTotal,
    };
  }, [priorUnpaidRows, referenceDate]);

  const includesPriorInCurrentTab =
    !searchAllMonths &&
    (filter === 'pending' || filter === 'overdue') &&
    includePriorPending &&
    priorUnpaidRows.length > 0;

  const hasActiveSearchFilters = Boolean(
    search.trim() ||
      categoryFilter !== 'all' ||
      accountFilter !== 'all' ||
      typeFilter !== 'all' ||
      searchAllMonths,
  );

  const filteredRows = useMemo(() => {
    const sourceRows = searchAllMonths
      ? allHistoryRows
      : includesPriorInCurrentTab
        ? [...priorUnpaidRows, ...allRows]
        : allRows;

    const rawQuery = search.trim();
    const normQuery = rawQuery ? normalizeSearchText(rawQuery) : '';
    const numericQuery = rawQuery.replace(/[R$\s.]/g, '').replace(',', '.');

    const matches = sourceRows.filter((row) => {
      if (filter === 'overdue' && !isRowOverdue(row, referenceDate)) return false;
      if (filter === 'pending' && (row.paid || row.kind === 'income')) return false;
      if (filter === 'paid' && !row.paid) return false;
      if (filter === 'income' && row.kind !== 'income') return false;
      if (categoryFilter !== 'all' && row.categoryId !== categoryFilter) return false;
      if (accountFilter !== 'all' && row.accountId !== accountFilter) return false;
      if (typeFilter !== 'all') {
        if (typeFilter === 'invoice' && row.kind !== 'invoice_payment') return false;
        if (typeFilter !== 'invoice' && (row.kind === 'invoice_payment' || row.recurrenceMode !== typeFilter)) {
          return false;
        }
      }
      if (normQuery) {
        const catName =
          state.categories.find((c) => c.id === row.categoryId)?.name ?? '';
        const accName =
          state.accounts.find((a) => a.id === row.accountId)?.name ?? '';
        const notes = row.transactionRef?.notes ?? '';
        const installmentTag = row.installmentTotal
          ? `${row.installmentNumber}/${row.installmentTotal}`
          : '';
        const haystack = normalizeSearchText(
          [
            row.description,
            catName,
            accName,
            notes,
            installmentTag,
            formatFullDate(row.date),
            formatShortDate(row.date),
            row.date,
            formatBRL(row.amount),
            row.amount.toFixed(2),
            row.amount.toFixed(2).replace('.', ','),
          ].join(' '),
        );
        const matchesText = haystack.includes(normQuery);
        const matchesNumeric =
          numericQuery.length > 0 &&
          /^\d+(\.\d+)?$/.test(numericQuery) &&
          (row.amount.toFixed(2).includes(numericQuery) ||
            String(row.amount).includes(numericQuery));

        if (!matchesText && !matchesNumeric) {
          return false;
        }
      }
      return true;
    });

    return matches.slice().sort((a, b) => {
      const dateDiff =
        sortOrder === 'desc'
          ? b.date.localeCompare(a.date)
          : a.date.localeCompare(b.date);
      if (dateDiff !== 0) return dateDiff;
      return a.description.localeCompare(b.description);
    });
  }, [
    allRows,
    allHistoryRows,
    priorUnpaidRows,
    searchAllMonths,
    includesPriorInCurrentTab,
    filter,
    categoryFilter,
    accountFilter,
    typeFilter,
    search,
    sortOrder,
    state.categories,
    state.accounts,
    referenceDate,
  ]);

  const filteredTotals = useMemo(() => {
    let incomes = 0;
    let outflows = 0;
    for (const r of filteredRows) {
      if (r.kind === 'income') incomes = roundCents(incomes + r.amount);
      else if (r.kind === 'expense' || r.kind === 'invoice_payment') {
        outflows = roundCents(outflows + r.amount);
      }
    }
    return { incomes, outflows };
  }, [filteredRows]);

  const groupedByMonth = useMemo(() => {
    const groups: Array<{
      monthKey: string;
      rows: MonthLedgerRow[];
      incomes: number;
      outflows: number;
      pendingOutflows: number;
      overdueOutflows: number;
      overdueCount: number;
    }> = [];

    const map = new Map<string, (typeof groups)[number]>();

    for (const row of filteredRows) {
      const mk = getMonthKeyFromDate(row.date);
      let group = map.get(mk);
      if (!group) {
        group = {
          monthKey: mk,
          rows: [],
          incomes: 0,
          outflows: 0,
          pendingOutflows: 0,
          overdueOutflows: 0,
          overdueCount: 0,
        };
        map.set(mk, group);
        groups.push(group);
      }
      group.rows.push(row);
      if (row.kind === 'income') {
        group.incomes += row.amount;
      } else if (row.kind === 'expense' || row.kind === 'invoice_payment') {
        group.outflows += row.amount;
        if (!row.paid) {
          group.pendingOutflows += row.amount;
          if (isRowOverdue(row, referenceDate)) {
            group.overdueOutflows += row.amount;
            group.overdueCount += 1;
          }
        }
      }
    }

    return groups;
  }, [filteredRows, referenceDate]);

  const totals = useMemo(() => {
    let incomes = 0;
    let directExpenses = 0;
    let invoices = 0;
    let paidOutflows = 0;
    let pendingOutflows = 0;
    let pendingCount = 0;
    let overdueOutflows = 0;
    let overdueCount = 0;

    for (const r of allRows) {
      if (r.kind === 'income') {
        incomes += r.amount;
      } else if (r.kind === 'expense') {
        directExpenses += r.amount;
        if (r.paid) {
          paidOutflows += r.amount;
        } else {
          pendingOutflows += r.amount;
          pendingCount += 1;
          if (isRowOverdue(r, referenceDate)) {
            overdueOutflows += r.amount;
            overdueCount += 1;
          }
        }
      } else if (r.kind === 'invoice_payment') {
        invoices += r.amount;
        if (r.paid) {
          paidOutflows += r.amount;
        } else {
          pendingOutflows += r.amount;
          pendingCount += 1;
          if (isRowOverdue(r, referenceDate)) {
            overdueOutflows += r.amount;
            overdueCount += 1;
          }
        }
      }
    }

    return {
      incomes,
      directExpenses,
      invoices,
      totalOutflows: directExpenses + invoices,
      paidOutflows,
      pendingOutflows,
      pendingCount,
      overdueOutflows,
      overdueCount,
      net: incomes - directExpenses - invoices,
    };
  }, [allRows, referenceDate]);

  const combinedOverdueCount = totals.overdueCount + priorSummary.overdueCount;
  const combinedOverdueOutflows = roundCents(totals.overdueOutflows + priorSummary.overdueTotal);
  const combinedPendingCount = totals.pendingCount + priorSummary.count;
  const showMonthGroups =
    isMultiMonth || searchAllMonths || includesPriorInCurrentTab || groupedByMonth.length > 1;

  function clearAllSearchFilters() {
    setSearch('');
    setSearchAllMonths(false);
    setCategoryFilter('all');
    setAccountFilter('all');
    setTypeFilter('all');
  }

  function activateRangeMode() {
    setRangeStartMonth(addMonthsToMonthKey(monthKey, -1));
    setRangeEndMonth(monthKey);
    setPeriodMode('range');
  }

  function applyRangePreset(from: string, to: string) {
    setRangeStartMonth(from);
    setRangeEndMonth(to);
    setPeriodMode('range');
  }

  function getStatusLabel(row: MonthLedgerRow): { text: string; className: string } {
    const isPriorMonth = !searchAllMonths && getMonthKeyFromDate(row.date) < activeStartMonth;
    if (row.paid) {
      return { text: 'Conciliado', className: 'text-emerald-600 dark:text-emerald-400 font-medium' };
    }
    if (row.source === 'card_invoice') {
      const hasPartialPaid = Boolean(row.invoicePaidAmount && row.invoicePaidAmount > 0);
      if (row.invoiceStatus === 'overdue') {
        const base = hasPartialPaid ? 'Parcial · Vencida' : 'Fatura vencida';
        return {
          text: isPriorMonth ? `${base} · Mês anterior` : base,
          className: 'text-rose-600 dark:text-rose-400 font-medium',
        };
      }
      if (hasPartialPaid) {
        return {
          text: isPriorMonth ? 'Parcialmente paga · Mês anterior' : 'Parcialmente paga',
          className: 'text-emerald-700 dark:text-emerald-400 font-medium',
        };
      }
      if (row.invoiceStatus === 'closed') {
        return {
          text: isPriorMonth ? 'Fatura fechada · Mês anterior' : 'Fatura fechada',
          className: 'text-amber-600 dark:text-amber-400 font-medium',
        };
      }
      return {
        text: isPriorMonth ? 'Fatura aberta · Mês anterior' : 'Fatura aberta',
        className: 'text-slate-600 dark:text-slate-400',
      };
    }
    if (row.kind === 'income') {
      return { text: 'Previsto', className: 'text-slate-500 dark:text-slate-400' };
    }
    if (row.date < referenceDate) {
      return {
        text: isPriorMonth ? 'Vencido · Mês anterior' : 'Vencido',
        className: 'text-rose-600 dark:text-rose-400 font-medium',
      };
    }
    if (row.date === referenceDate) {
      return { text: 'Vence hoje', className: 'text-amber-600 dark:text-amber-400 font-medium' };
    }
    return {
      text: isPriorMonth ? 'Pendente · Mês anterior' : 'A pagar',
      className: isPriorMonth
        ? 'text-amber-700 dark:text-amber-400 font-medium'
        : 'text-slate-600 dark:text-slate-400',
    };
  }

  function renderMobileRowCard(row: MonthLedgerRow) {
    const category = state.categories.find((c) => c.id === row.categoryId);
    const account = state.accounts.find((a) => a.id === row.accountId);
    const status = getStatusLabel(row);
    const isInvoice = row.kind === 'invoice_payment';
    const overdue = isRowOverdue(row, referenceDate);

    return (
      <div
        key={row.id}
        className={`p-4 space-y-3 ${overdue ? 'bg-rose-50/40 dark:bg-rose-500/5' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {isInvoice && (
                <CreditCardIcon
                  className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
                  aria-hidden="true"
                />
              )}
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                {row.description}
                {row.installmentTotal ? (
                  <span className="ml-1 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                    ({row.installmentNumber}/{row.installmentTotal})
                  </span>
                ) : null}
              </p>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {showMonthGroups ? formatFullDate(row.date) : formatShortDate(row.date)} ·{' '}
              {category?.name ?? 'Outros'}
              {account ? ` · ${account.name}` : ''}
            </p>
            {row.source === 'card_invoice' &&
              row.invoicePaidAmount !== undefined &&
              row.invoicePaidAmount > 0 && (
                <p className="mt-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                  Saldo restante · {formatBRL(row.invoicePaidAmount)} já pagos de{' '}
                  {formatBRL(row.invoiceItemsTotal ?? row.amount + row.invoicePaidAmount)}
                </p>
              )}
            {row.transactionRef?.notes && (
              <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400/90 truncate">
                {row.transactionRef.notes}
              </p>
            )}
          </div>

          <div className="text-right shrink-0">
            <p
              className={`font-mono text-sm font-semibold tabular-nums ${
                row.kind === 'income'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {row.kind === 'income' ? '+' : '-'}
              {formatBRL(row.amount)}
            </p>
            <p className={`mt-0.5 text-[11px] ${status.className}`}>{status.text}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {row.source === 'card_invoice' && row.cardId && row.invoiceMonth ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const card = state.cards.find((c) => c.id === row.cardId);
                  if (card) {
                    onOpenPayInvoice(
                      getCardInvoiceSummary(
                        card,
                        row.invoiceMonth!,
                        state.cardPurchases,
                        state.paidInvoices,
                        referenceDate,
                      ),
                    );
                  }
                }}
                className="rounded-md bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-medium text-white transition-colors"
              >
                {row.invoicePaidAmount && row.invoicePaidAmount > 0
                  ? 'Pagar restante'
                  : 'Pagar / Adiantar'}
              </button>
              <button
                type="button"
                onClick={() => onGoToCard(row.cardId!)}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Ver compras
              </button>
            </>
          ) : isInvoice && row.cardId && row.invoiceMonth ? (
            <button
              type="button"
              onClick={() => setConfirmReopenRow(row)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Estornar
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onTogglePaid(row.id)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  row.paid
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                }`}
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                {row.paid ? 'Desfazer' : 'Conciliar'}
              </button>
              {row.transactionRef && (
                <button
                  type="button"
                  onClick={() => onEditTransaction(row.transactionRef!)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                  Editar
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDeleteRow(row)}
                className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Excluir
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  function renderDesktopRow(row: MonthLedgerRow) {
    const category = state.categories.find((c) => c.id === row.categoryId);
    const account = state.accounts.find((a) => a.id === row.accountId);
    const status = getStatusLabel(row);
    const isInvoice = row.kind === 'invoice_payment';
    const overdue = isRowOverdue(row, referenceDate);

    return (
      <tr
        key={row.id}
        className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
          overdue ? 'bg-rose-50/35 dark:bg-rose-500/[0.04]' : ''
        }`}
      >
        <td className="whitespace-nowrap py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
          {showMonthGroups ? formatFullDate(row.date) : formatShortDate(row.date)}
        </td>

        <td className="py-3 px-3">
          <div className="flex items-center gap-2">
            {isInvoice && (
              <CreditCardIcon
                className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
                aria-hidden="true"
              />
            )}
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {row.description}
              {row.installmentTotal ? (
                <span className="ml-1.5 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                  ({row.installmentNumber}/{row.installmentTotal})
                </span>
              ) : null}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {row.source === 'card_invoice' && row.cardId ? (
              <>
                <span>
                  {row.invoiceItemCount}{' '}
                  {row.invoiceItemCount === 1 ? 'compra no crédito' : 'compras no crédito'}
                </span>
                {row.invoicePaidAmount !== undefined && row.invoicePaidAmount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                      Saldo restante ({formatBRL(row.invoicePaidAmount)} já pagos de{' '}
                      {formatBRL(row.invoiceItemsTotal ?? row.amount + row.invoicePaidAmount)})
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onGoToCard(row.cardId!)}
                  className="text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Ver detalhes da fatura
                </button>
              </>
            ) : row.recurrenceMode === 'fixed' ? (
              <span>Recorrente mensal</span>
            ) : row.recurrenceMode === 'installment' ? (
              <span>Parcelado</span>
            ) : isInvoice ? (
              <span>
                Pagamento de fatura conciliado
                {row.invoiceMonth ? ` · Ref. ${formatMonthShort(row.invoiceMonth)}` : ''}
              </span>
            ) : (
              <span>Lançamento único</span>
            )}
            {row.transactionRef?.notes && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-700 dark:text-amber-400/90">
                  {row.transactionRef.notes}
                </span>
              </>
            )}
          </div>
        </td>

        <td className="whitespace-nowrap py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
          {category?.name ?? 'Outros'}
        </td>

        <td className="whitespace-nowrap py-3 px-3 text-xs text-slate-600 dark:text-slate-400">
          {account?.name ?? '—'}
        </td>

        <td className={`whitespace-nowrap py-3 px-3 text-xs ${status.className}`}>
          {status.text}
        </td>

        <td
          className={`whitespace-nowrap py-3 px-3 text-right font-mono text-sm font-semibold tabular-nums ${
            row.kind === 'income'
              ? 'text-emerald-700 dark:text-emerald-400'
              : 'text-slate-900 dark:text-slate-100'
          }`}
        >
          {row.kind === 'income' ? '+' : '-'}
          {formatBRL(row.amount)}
        </td>

        <td className="whitespace-nowrap py-3 pl-3 pr-5 text-right">
          <div className="inline-flex items-center justify-end gap-1.5">
            {row.source === 'card_invoice' && row.cardId && row.invoiceMonth ? (
              <button
                type="button"
                onClick={() => {
                  const card = state.cards.find((c) => c.id === row.cardId);
                  if (card) {
                    onOpenPayInvoice(
                      getCardInvoiceSummary(
                        card,
                        row.invoiceMonth!,
                        state.cardPurchases,
                        state.paidInvoices,
                        referenceDate,
                      ),
                    );
                  }
                }}
                aria-label={`Pagar ${row.description}`}
                className="rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-xs font-medium text-white transition-colors whitespace-nowrap"
              >
                {row.invoicePaidAmount && row.invoicePaidAmount > 0
                  ? 'Pagar restante'
                  : 'Pagar / Adiantar'}
              </button>
            ) : isInvoice && row.cardId && row.invoiceMonth ? (
              <button
                type="button"
                onClick={() => setConfirmReopenRow(row)}
                aria-label={`Estornar pagamento de ${row.description}`}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Estornar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onTogglePaid(row.id)}
                  aria-label={
                    row.paid
                      ? `Desmarcar conciliação de ${row.description}`
                      : `Marcar ${row.description} como conciliado`
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                    row.paid
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400'
                  }`}
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  {row.paid ? 'Desfazer' : 'Conciliar'}
                </button>
                {row.transactionRef && (
                  <button
                    type="button"
                    onClick={() => onEditTransaction(row.transactionRef!)}
                    aria-label={`Editar ${row.description}`}
                    title="Editar lançamento"
                    className="rounded-md p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmDeleteRow(row)}
                  aria-label={`Excluir ${row.description}`}
                  title="Excluir lançamento"
                  className="rounded-md p-1.5 text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </td>
      </tr>
    );
  }

  return (
    <div className="space-y-5">
      {/* Period Selector: Single Month vs Custom Month Range */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3.5 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900/90 p-1">
              <button
                type="button"
                onClick={() => setPeriodMode('single')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodMode === 'single'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Mês único
              </button>
              <button
                type="button"
                onClick={activateRangeMode}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodMode === 'range'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <CalendarRange className="h-3.5 w-3.5" aria-hidden="true" />
                Intervalo de meses
              </button>
            </div>

            {periodMode === 'single' ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Exibindo <strong className="text-slate-800 dark:text-slate-200">{formatMonthLong(monthKey)}</strong>. Use{' '}
                <button
                  type="button"
                  onClick={activateRangeMode}
                  className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Intervalo de meses
                </button>{' '}
                para somar atrasados de meses anteriores com os a vencer.
              </p>
            ) : (
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {periodLabel} ·{' '}
                <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {normalizedRange.monthKeys.length}{' '}
                  {normalizedRange.monthKeys.length === 1 ? 'mês' : 'meses'}
                </span>
              </span>
            )}
          </div>

          {periodMode === 'range' && (
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
                <label className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium">De</span>
                  <input
                    type="month"
                    value={rangeStartMonth}
                    onChange={(e) => {
                      if (e.target.value) setRangeStartMonth(e.target.value);
                    }}
                    aria-label="Mês inicial do intervalo"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-medium">Até</span>
                  <input
                    type="month"
                    value={rangeEndMonth}
                    onChange={(e) => {
                      if (e.target.value) setRangeEndMonth(e.target.value);
                    }}
                    aria-label="Mês final do intervalo"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  {
                    label: 'Mês ant. + Atual',
                    from: addMonthsToMonthKey(monthKey, -1),
                    to: monthKey,
                  },
                  {
                    label: 'Últimos 3m',
                    from: addMonthsToMonthKey(monthKey, -2),
                    to: monthKey,
                  },
                  {
                    label: 'Próx. 3m',
                    from: monthKey,
                    to: addMonthsToMonthKey(monthKey, 2),
                  },
                  {
                    label: `Ano ${monthKey.slice(0, 4)}`,
                    from: `${monthKey.slice(0, 4)}-01`,
                    to: `${monthKey.slice(0, 4)}-12`,
                  },
                ].map((preset) => {
                  const active =
                    normalizedRange.from === preset.from && normalizedRange.to === preset.to;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyRangePreset(preset.from, preset.to)}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Period Totals Strip */}
      <section className="grid grid-cols-2 divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-4 sm:p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMultiMonth ? 'Entradas no intervalo' : 'Entradas no mês'}
          </p>
          <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
            +{formatBRL(totals.incomes)}
          </p>
        </div>

        <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-800 lg:border-l-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isMultiMonth ? 'Saídas no intervalo' : 'Saídas no mês'}
          </p>
          <p className="mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
            -{formatBRL(totals.totalOutflows)}
          </p>
          {totals.invoices > 0 && (
            <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400 font-mono tabular-nums">
              Inclui {formatBRL(totals.invoices)} em faturas
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            setIncludePriorPending(true);
            setFilter((curr) => (curr === 'overdue' ? 'all' : 'overdue'));
          }}
          className={`p-4 sm:p-5 text-left transition-colors ${
            filter === 'overdue'
              ? 'bg-rose-50/70 dark:bg-rose-500/10'
              : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
          }`}
        >
          <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {combinedOverdueCount > 0 && (
              <AlertTriangle className="h-3.5 w-3.5 text-rose-500 shrink-0" aria-hidden="true" />
            )}
            Vencidas (em atraso)
          </p>
          <p
            className={`mt-1 font-mono text-base sm:text-lg font-semibold tabular-nums whitespace-nowrap ${
              combinedOverdueCount > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {combinedOverdueCount > 0 ? `-${formatBRL(combinedOverdueOutflows)}` : formatBRL(0)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {combinedOverdueCount === 0
              ? 'Nenhuma conta atrasada'
              : priorSummary.overdueCount > 0
                ? `${combinedOverdueCount} atrasadas · ${priorSummary.overdueCount} de meses ant.`
                : `${combinedOverdueCount} ${combinedOverdueCount === 1 ? 'conta atrasada' : 'contas atrasadas'}`}
          </p>
        </button>

        <div className="p-4 sm:p-5 border-l border-slate-200 dark:border-slate-800 lg:border-l-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">Conciliado · Em aberto</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            <span className="text-emerald-700 dark:text-emerald-400">
              {formatBRL(totals.paidOutflows)}
            </span>
            <span className="mx-1.5 text-slate-300 dark:text-slate-700">/</span>
            <span className="text-slate-700 dark:text-slate-300">
              {formatBRL(totals.pendingOutflows)}
            </span>
          </p>
          {priorSummary.count > 0 ? (
            <button
              type="button"
              onClick={() => {
                setIncludePriorPending(true);
                setFilter('pending');
              }}
              className="mt-0.5 text-left text-[11px] font-medium text-amber-700 dark:text-amber-400 hover:underline font-mono tabular-nums"
            >
              +{formatBRL(priorSummary.total)} de meses anteriores ({priorSummary.count})
            </button>
          ) : (
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Saldo líquido:{' '}
              <span
                className={`font-mono font-medium tabular-nums ${
                  totals.net >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {formatBRL(totals.net, { signed: true })}
              </span>
            </p>
          )}
        </div>
      </section>

      {/* Filter & Search Toolbar + Ledger */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
        <div className="space-y-3 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-5 py-4">
          {/* Row 1: Status Tabs + Sort Order Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 dark:bg-slate-900/90 p-1 max-w-full">
              {[
                { id: 'all' as const, label: 'Todos' },
                {
                  id: 'overdue' as const,
                  label:
                    combinedOverdueCount > 0 ? `Vencidos (${combinedOverdueCount})` : 'Vencidos',
                },
                {
                  id: 'pending' as const,
                  label: combinedPendingCount > 0 ? `A Pagar (${combinedPendingCount})` : 'A Pagar',
                },
                { id: 'paid' as const, label: 'Conciliados' },
                { id: 'income' as const, label: 'Receitas' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFilter(item.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === item.id
                      ? item.id === 'overdue'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : item.id === 'overdue' && combinedOverdueCount > 0
                        ? 'text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSortOrder((curr) => (curr === 'desc' ? 'asc' : 'desc'))}
              title={
                sortOrder === 'desc'
                  ? 'Ordenado do mais recente para o mais antigo (estilo extrato). Clique para inverter.'
                  : 'Ordenado do mais antigo para o mais recente. Clique para inverter.'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
            >
              {sortOrder === 'desc' ? (
                <>
                  <ArrowDownWideNarrow className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Mais recentes
                </>
              ) : (
                <>
                  <ArrowUpNarrowWide className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  Mais antigos
                </>
              )}
            </button>
          </div>

          {/* Row 2: Prominent Search Bar + Scope & Facet Filters */}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar lançamento por nome, valor (ex: 590), data, conta ou observação..."
                aria-label="Filtrar lançamento por descrição, valor, data, conta, observação ou categoria"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pl-8 pr-8 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchAllMonths((v) => !v)}
                aria-pressed={searchAllMonths}
                className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  searchAllMonths
                    ? 'border-emerald-500/70 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600'
                }`}
              >
                {searchAllMonths ? 'Buscando em todos os meses' : 'Todos os meses'}
              </button>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filtrar por categoria"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">Todas categorias</option>
                {state.categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <select
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
                aria-label="Filtrar por conta corrente"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">Todas contas</option>
                {state.accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                aria-label="Filtrar por tipo de lançamento"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">Todos tipos</option>
                <option value="single">Único</option>
                <option value="installment">Parcelado</option>
                <option value="fixed">Recorrente</option>
                <option value="invoice">Fatura de cartão</option>
              </select>
            </div>
          </div>

          {/* Active Filter Result Summary */}
          {hasActiveSearchFilters && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {filteredRows.length}
                  </strong>{' '}
                  {filteredRows.length === 1 ? 'lançamento encontrado' : 'lançamentos encontrados'}
                  {searchAllMonths ? ' em todo o histórico' : ` em ${periodLabel}`}
                </span>
                {filteredTotals.incomes > 0 && (
                  <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    Entradas: +{formatBRL(filteredTotals.incomes)}
                  </span>
                )}
                {filteredTotals.outflows > 0 && (
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    Saídas: -{formatBRL(filteredTotals.outflows)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3">
                {!searchAllMonths && search.trim() && (
                  <button
                    type="button"
                    onClick={() => setSearchAllMonths(true)}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    Buscar em todos os meses
                  </button>
                )}
                <button
                  type="button"
                  onClick={clearAllSearchFilters}
                  className="font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:underline whitespace-nowrap"
                >
                  Limpar filtros
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Prior-month pending bills context strip */}
        {!searchAllMonths && priorSummary.count > 0 && (filter === 'pending' || filter === 'overdue') && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 dark:border-amber-500/20 bg-amber-50/70 dark:bg-amber-500/8 px-4 sm:px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
              <AlertTriangle
                className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                aria-hidden="true"
              />
              {includePriorPending ? (
                <span>
                  Incluindo{' '}
                  <strong>
                    {priorSummary.count}{' '}
                    {priorSummary.count === 1
                      ? 'conta pendente de mês anterior'
                      : 'contas pendentes de meses anteriores'}
                  </strong>{' '}
                  (<span className="font-mono tabular-nums">{formatBRL(priorSummary.total)}</span>)
                  nesta lista.
                </span>
              ) : (
                <span>
                  Há{' '}
                  <strong>
                    {priorSummary.count}{' '}
                    {priorSummary.count === 1
                      ? 'conta em aberto de mês anterior'
                      : 'contas em aberto de meses anteriores'}
                  </strong>{' '}
                  (<span className="font-mono tabular-nums">{formatBRL(priorSummary.total)}</span>)
                  ocultas nesta lista.
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {includePriorPending && sortOrder === 'desc' && (
                <button
                  type="button"
                  onClick={() => setSortOrder('asc')}
                  className="text-xs font-semibold text-amber-900 dark:text-amber-200 hover:underline whitespace-nowrap"
                >
                  Colocar atrasadas no topo
                </button>
              )}
              <button
                type="button"
                onClick={() => setIncludePriorPending((v) => !v)}
                className="text-xs font-medium text-amber-900 dark:text-amber-300 hover:underline whitespace-nowrap"
              >
                {includePriorPending ? 'Ocultar meses anteriores' : 'Mostrar meses anteriores'}
              </button>
            </div>
          </div>
        )}

        {!searchAllMonths && priorSummary.count > 0 && filter === 'all' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200/80 dark:border-rose-500/20 bg-rose-50/60 dark:bg-rose-500/8 px-4 sm:px-5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200">
              <AlertTriangle
                className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                aria-hidden="true"
              />
              <span>
                Atenção:{' '}
                <strong>
                  {priorSummary.count}{' '}
                  {priorSummary.count === 1
                    ? 'conta em aberto de mês anterior'
                    : 'contas em aberto de meses anteriores'}
                </strong>{' '}
                (<span className="font-mono tabular-nums">{formatBRL(priorSummary.total)}</span>)
                antes de {periodLabel}.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIncludePriorPending(true);
                setFilter('pending');
              }}
              className="rounded-md bg-rose-600 hover:bg-rose-500 px-3 py-1 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              Ver em A Pagar
            </button>
          </div>
        )}

        {/* Ledger List (Mobile cards + Desktop table) */}
        {filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Nenhum lançamento encontrado em {searchAllMonths ? 'todo o histórico' : periodLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {!searchAllMonths && search.trim()
                ? 'Tente buscar em todos os meses, limpar os filtros ou ajustar o termo pesquisado.'
                : 'Ajuste o intervalo, os filtros ou registre uma nova despesa ou receita.'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {!searchAllMonths && search.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchAllMonths(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/60 bg-emerald-50 dark:bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors"
                >
                  Buscar em todos os meses
                </button>
              )}
              {hasActiveSearchFilters && (
                <button
                  type="button"
                  onClick={clearAllSearchFilters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Limpar filtros
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenLaunch('account_expense')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Novo Lançamento
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 md:hidden">
              {showMonthGroups
                ? groupedByMonth.map((group) => {
                    const isPriorGroup = !searchAllMonths && group.monthKey < activeStartMonth;
                    return (
                      <div key={group.monthKey}>
                        <div
                          className={`flex items-center justify-between gap-2 px-4 py-2 border-y ${
                            isPriorGroup
                              ? 'bg-rose-50/80 dark:bg-rose-500/12 border-rose-200/80 dark:border-rose-500/25'
                              : 'bg-slate-100/90 dark:bg-slate-900/90 border-slate-200/80 dark:border-slate-800'
                          }`}
                        >
                          <div>
                            <p className="text-xs font-semibold text-slate-900 dark:text-white">
                              {formatMonthLong(group.monthKey)}
                              {isPriorGroup && (
                                <span className="ml-1.5 font-medium text-rose-700 dark:text-rose-300">
                                  · Mês anterior
                                </span>
                              )}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {group.rows.length}{' '}
                              {group.rows.length === 1 ? 'lançamento' : 'lançamentos'}
                              {group.overdueCount > 0 ? ` · ${group.overdueCount} venc.` : ''}
                            </p>
                          </div>
                          <div className="text-right font-mono text-xs tabular-nums">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">
                              Em aberto: {formatBRL(group.pendingOutflows)}
                            </p>
                          </div>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                          {group.rows.map((row) => renderMobileRowCard(row))}
                        </div>
                      </div>
                    );
                  })
                : filteredRows.map((row) => renderMobileRowCard(row))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 pl-5 pr-3">Data</th>
                    <th className="py-3 px-3">Descrição</th>
                    <th className="py-3 px-3">Categoria</th>
                    <th className="py-3 px-3">Conta</th>
                    <th className="py-3 px-3">Situação</th>
                    <th className="py-3 px-3 text-right">Valor</th>
                    <th className="py-3 pl-3 pr-5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {showMonthGroups
                    ? groupedByMonth.map((group) => {
                        const isPriorGroup = !searchAllMonths && group.monthKey < activeStartMonth;
                        return (
                          <Fragment key={group.monthKey}>
                            <tr
                              className={
                                isPriorGroup
                                  ? 'bg-rose-50/75 dark:bg-rose-500/12'
                                  : 'bg-slate-100/80 dark:bg-slate-900/80'
                              }
                            >
                              <td colSpan={7} className="px-5 py-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      {formatMonthLong(group.monthKey)}
                                    </span>
                                    {isPriorGroup && (
                                      <span className="font-semibold text-rose-700 dark:text-rose-300">
                                        · Pendentes de mês anterior
                                      </span>
                                    )}
                                    <span className="text-slate-500 dark:text-slate-400">
                                      · {group.rows.length}{' '}
                                      {group.rows.length === 1 ? 'lançamento' : 'lançamentos'}
                                    </span>
                                    {group.overdueCount > 0 && (
                                      <span className="font-medium text-rose-600 dark:text-rose-400">
                                        · {group.overdueCount}{' '}
                                        {group.overdueCount === 1 ? 'vencida' : 'vencidas'} (
                                        {formatBRL(group.overdueOutflows)})
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-4 font-mono tabular-nums text-xs">
                                    {group.incomes > 0 && (
                                      <span className="text-emerald-700 dark:text-emerald-400">
                                        Entradas +{formatBRL(group.incomes)}
                                      </span>
                                    )}
                                    <span className="text-slate-700 dark:text-slate-300">
                                      Saídas -{formatBRL(group.outflows)}
                                    </span>
                                    <span className="font-semibold text-slate-900 dark:text-white">
                                      Em aberto: {formatBRL(group.pendingOutflows)}
                                    </span>
                                  </div>
                                </div>
                              </td>
                            </tr>
                            {group.rows.map((row) => renderDesktopRow(row))}
                          </Fragment>
                        );
                      })
                    : filteredRows.map((row) => renderDesktopRow(row))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Delete confirmation dialog (single & recurring/installment) */}
      {confirmDeleteRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-tx-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3 id="delete-tx-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {confirmDeleteRow.seriesId
                ? 'Excluir lançamento repetido'
                : confirmDeleteRow.kind === 'income'
                  ? 'Excluir receita'
                  : 'Excluir despesa'}
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {confirmDeleteRow.seriesId ? (
                <>
                  <strong className="text-slate-900 dark:text-slate-200">
                    {confirmDeleteRow.description}
                  </strong>{' '}
                  ({formatBRL(confirmDeleteRow.amount)}) faz parte de uma série recorrente ou
                  parcelada. O que deseja excluir?
                </>
              ) : (
                <>
                  Deseja apagar{' '}
                  <strong className="text-slate-900 dark:text-slate-200">
                    {confirmDeleteRow.description}
                  </strong>{' '}
                  no valor de{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-200">
                    {formatBRL(confirmDeleteRow.amount)}
                  </strong>
                  ?
                </>
              )}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {confirmDeleteRow.seriesId ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTransaction(confirmDeleteRow.id, false);
                      setConfirmDeleteRow(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Excluir apenas este mês
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteTransaction(confirmDeleteRow.id, true);
                      setConfirmDeleteRow(null);
                    }}
                    className="w-full rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Excluir todas as parcelas/repetições
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTransaction(confirmDeleteRow.id, false);
                    setConfirmDeleteRow(null);
                  }}
                  className="w-full rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
                >
                  Sim, apagar lançamento
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDeleteRow(null)}
                className="w-full rounded-lg px-4 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirm reverse paid card invoice */}
      {confirmReopenRow && confirmReopenRow.cardId && confirmReopenRow.invoiceMonth && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reopen-ledger-invoice-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmReopenRow(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3
              id="reopen-ledger-invoice-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Estornar pagamento da fatura?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              O pagamento de{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {confirmReopenRow.description} ({formatMonthLong(confirmReopenRow.invoiceMonth)})
              </strong>{' '}
              no valor de{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-200">
                {formatBRL(confirmReopenRow.amount)}
              </strong>{' '}
              será estornado da conta corrente e este valor voltará ao saldo em aberto da fatura.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReopenRow(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Manter pago
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmReopenRow.source === 'transaction') {
                    onDeleteTransaction(confirmReopenRow.id, false);
                  } else {
                    onReopenInvoice(confirmReopenRow.cardId!, confirmReopenRow.invoiceMonth!);
                  }
                  setConfirmReopenRow(null);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Sim, estornar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
