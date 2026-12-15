import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  CardInvoiceSummary,
  MonthLedgerRow,
  NavTab,
  SmartAlert,
  Transaction,
} from '../types/finance';
import {
  getAccountBalances,
  getCardInvoiceSummary,
  getCardMetrics,
  getCategoryBarBreakdown,
  getMonthLedgerRows,
  getMonthlyCashFlowSeries,
} from '../utils/finance';
import { formatBRL, formatMonthLong, formatShortDate, roundCents } from '../utils/format';
import { CategoryBarChart, PeriodBarChart } from './charts/CashFlowCharts';
import type { LaunchMode } from './TransactionModal';

interface OverviewViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  alerts: SmartAlert[];
  hideValues: boolean;
  onToggleHideValues: () => void;
  onSelectMonth: (monthKey: string) => void;
  onNavigate: (tab: NavTab) => void;
  onOpenLaunch: (mode: LaunchMode, cardId?: string) => void;
  onEditTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (txId: string, deleteSeries: boolean) => void;
  onPayTransaction: (txId: string) => void;
  onOpenPayInvoice: (invoice: CardInvoiceSummary) => void;
  onDismissAlert: (alertId: string) => void;
}

export function OverviewView({
  state,
  monthKey,
  referenceDate,
  alerts,
  hideValues,
  onToggleHideValues,
  onSelectMonth,
  onNavigate,
  onOpenLaunch,
  onEditTransaction,
  onDeleteTransaction,
  onPayTransaction,
  onOpenPayInvoice,
  onDismissAlert,
}: OverviewViewProps) {
  const [catFilter, setCatFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [listFilter, setListFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<MonthLedgerRow | null>(null);

  const money = (value: number, options?: { signed?: boolean }) =>
    hideValues ? 'R$ •••••' : formatBRL(value, options);

  const accountSnapshots = state.accounts.map((acc) => ({
    account: acc,
    balances: getAccountBalances(acc, state, monthKey, referenceDate),
  }));

  const totalRealizedBalance = accountSnapshots.reduce(
    (sum, a) => sum + a.balances.realizedBalance,
    0,
  );
  const totalProjectedBalance = accountSnapshots.reduce(
    (sum, a) => sum + a.balances.projectedBalance,
    0,
  );

  const ledger = getMonthLedgerRows(state, monthKey, referenceDate);
  const totalIncomes = ledger
    .filter((r) => r.kind === 'income')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalDirectExpenses = ledger
    .filter((r) => r.kind === 'expense')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalCardInvoices = ledger
    .filter((r) => r.kind === 'invoice_payment')
    .reduce((sum, r) => sum + r.amount, 0);
  const totalPendingOutflows = ledger
    .filter((r) => (r.kind === 'expense' || r.kind === 'invoice_payment') && !r.paid)
    .reduce((sum, r) => sum + r.amount, 0);
  const netMonthResult = totalIncomes - totalDirectExpenses - totalCardInvoices;

  const periodSeries = useMemo(
    () => getMonthlyCashFlowSeries(state, monthKey, referenceDate, 3, 2),
    [state, monthKey, referenceDate],
  );
  const categoryBars = useMemo(
    () => getCategoryBarBreakdown(state, [monthKey], catFilter),
    [state, monthKey, catFilter],
  );

  const cardSummaries = state.cards.map((card) => ({
    card,
    metrics: getCardMetrics(card, state.cardPurchases, state.paidInvoices),
    invoice: getCardInvoiceSummary(card, monthKey, state.cardPurchases, state.paidInvoices, referenceDate),
  }));

  const totalCardLimit = roundCents(cardSummaries.reduce((sum, c) => sum + c.metrics.limit, 0));
  const totalCardUsed = roundCents(cardSummaries.reduce((sum, c) => sum + c.metrics.usedLimit, 0));
  const totalCardAvailable = roundCents(
    cardSummaries.reduce((sum, c) => sum + Math.max(0, c.metrics.availableLimit), 0),
  );

  const recentMonthEntries = ledger
    .filter((r) => {
      if (listFilter === 'expense') return r.kind === 'expense' || r.kind === 'invoice_payment';
      if (listFilter === 'income') return r.kind === 'income';
      return r.kind === 'expense' || r.kind === 'income' || r.kind === 'invoice_payment';
    })
    .slice()
    .sort((a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return a.description.localeCompare(b.description);
    })
    .slice(0, 6);

  const urgentAlerts = alerts.slice(0, 3);

  function handleAlertAction(alert: SmartAlert) {
    if (alert.actionType === 'pay_transaction') {
      onPayTransaction(alert.targetId);
    } else if (alert.actionType === 'pay_invoice' && alert.invoiceMonth) {
      const card = state.cards.find((c) => c.id === alert.targetId);
      if (card) {
        const inv = getCardInvoiceSummary(
          card,
          alert.invoiceMonth,
          state.cardPurchases,
          state.paidInvoices,
          referenceDate,
        );
        onOpenPayInvoice(inv);
      }
    } else if (alert.actionType === 'view_account') {
      onNavigate('accounts');
    } else if (alert.actionType === 'view_card') {
      onNavigate('cards');
    }
  }

  return (
    <div className="space-y-6">
      {/* Smart Due-Date Alerts Banner */}
      {urgentAlerts.length > 0 && (
        <section
          aria-label="Alertas inteligentes de vencimentos"
          className="rounded-2xl border border-amber-300/70 dark:border-amber-500/30 bg-amber-50/80 dark:bg-amber-500/8 px-5 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-200/80 dark:border-amber-500/20">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>Vencimentos próximos ({alerts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-amber-900 dark:text-amber-300 hover:underline whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>

          <ul className="divide-y divide-amber-200/60 dark:divide-amber-500/15">
            {urgentAlerts.map((alert) => {
              const isOverdue = alert.severity === 'overdue';
              return (
                <li
                  key={alert.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-3 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className={`text-xs font-semibold ${
                          isOverdue
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {isOverdue
                          ? 'Vencido'
                          : alert.severity === 'today'
                            ? 'Vence hoje'
                            : alert.severity === 'warning'
                              ? 'Atenção'
                              : 'Próximo'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {alert.title}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{alert.detail}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {alert.amount !== undefined && (
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {money(alert.amount)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAlertAction(alert)}
                      className="rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap"
                    >
                      {alert.actionType === 'pay_transaction'
                        ? 'Pagar'
                        : alert.actionType === 'pay_invoice'
                          ? 'Pagar fatura'
                          : 'Verificar'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissAlert(alert.id)}
                      aria-label={`Dispensar alerta ${alert.title}`}
                      className="rounded p-1 text-slate-400 hover:bg-amber-100 dark:hover:bg-amber-500/20 hover:text-slate-700 dark:hover:text-amber-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Clean Hero Balance & 4-Column Strip */}
      <section
        aria-label="Resumo financeiro do mês"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 fintech-hero-surface overflow-hidden"
      >
        <div className="p-6 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-8">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Saldo disponível · {formatMonthLong(monthKey)}
                </p>
                <button
                  type="button"
                  onClick={onToggleHideValues}
                  aria-label={hideValues ? 'Mostrar valores financeiros' : 'Ocultar valores financeiros'}
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
                >
                  {hideValues ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>

              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <p className="font-mono text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                  {money(totalRealizedBalance)}
                </p>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  Previsto:{' '}
                  <strong
                    className={
                      totalProjectedBalance < 0
                        ? 'text-rose-600 dark:text-rose-400 font-semibold'
                        : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                    }
                  >
                    {money(totalProjectedBalance)}
                  </strong>
                </span>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 sm:pt-0 sm:border-t-0 sm:border-l sm:pl-8">
              <div className="flex items-center gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Crédito liberado em cartões
                </p>
                {state.cards.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('cards')}
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Ver cartões
                    </button>
                  </>
                )}
              </div>

              {state.cards.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-amber-600 dark:text-amber-400">
                    {money(totalCardAvailable)}
                  </p>
                  <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    de {money(totalCardLimit)} · Em uso: {money(totalCardUsed)}
                  </span>
                </div>
              ) : (
                <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <p className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums text-slate-400 dark:text-slate-500">
                    {money(0)}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate('cards')}
                    className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    Cadastrar cartão
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenLaunch('income')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
            >
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              Nova Receita
            </button>
            <button
              type="button"
              onClick={() => onOpenLaunch('account_expense')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <ArrowDownRight className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" aria-hidden="true" />
              Nova Despesa
            </button>
            <button
              type="button"
              onClick={() =>
                state.cards.length > 0 ? onOpenLaunch('card_purchase') : onNavigate('cards')
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <CreditCardIcon className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" aria-hidden="true" />
              {state.cards.length > 0 ? 'Compra no Cartão' : 'Cadastrar Cartão'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('accounts')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              Ajustar Saldo
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-y divide-slate-200 dark:divide-slate-800/90 border-t border-slate-200 dark:border-slate-800/90 lg:grid-cols-4 lg:divide-y-0 lg:divide-x bg-white/60 dark:bg-[#0D1321]/70">
          <div className="px-6 py-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Receitas</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {money(totalIncomes)}
            </p>
          </div>

          <div className="px-6 py-4 border-l border-slate-200 dark:border-slate-800/90 lg:border-l-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Despesas</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
              {money(totalDirectExpenses + totalCardInvoices)}
            </p>
            {totalPendingOutflows > 0 && (
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                A pagar: {money(totalPendingOutflows)}
              </p>
            )}
          </div>

          <div className="px-6 py-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Faturas de cartão</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {money(totalCardInvoices)}
            </p>
          </div>

          <div className="px-6 py-4 border-l border-slate-200 dark:border-slate-800/90 lg:border-l-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Resultado do mês</p>
            <p
              className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                netMonthResult >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {money(netMonthResult, { signed: true })}
            </p>
          </div>
        </div>
      </section>

      {/* Only 2 Clean Bar Charts: By Period & By Category */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Receitas e Despesas por Período
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Comparativo mensal em barras
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Ampliar período
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <PeriodBarChart
            data={periodSeries}
            selectedMonthKey={monthKey}
            onSelectMonth={onSelectMonth}
          />
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 lg:col-span-5 flex flex-col">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Por Categoria
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {formatMonthLong(monthKey)}
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5">
              {[
                { id: 'all' as const, label: 'Todas' },
                { id: 'expense' as const, label: 'Despesas' },
                { id: 'income' as const, label: 'Receitas' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCatFilter(opt.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                    catFilter === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1">
            <CategoryBarChart
              items={categoryBars.slice(0, 7)}
              emptyMessage={`Nenhum lançamento em ${formatMonthLong(monthKey)}.`}
            />
          </div>

          <div className="mt-4 border-t border-slate-100 dark:border-slate-800/80 pt-3 flex items-center justify-end">
            <button
              type="button"
              onClick={() => onNavigate('categories')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
            >
              Gerenciar categorias
            </button>
          </div>
        </section>
      </div>

      {/* Bottom Essentials Row: Monthly Entries (Edit/Delete) + Accounts & Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Lançamentos do Mês
            </h2>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-0.5">
                {[
                  { id: 'all' as const, label: 'Todos' },
                  { id: 'expense' as const, label: 'Despesas' },
                  { id: 'income' as const, label: 'Receitas' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setListFilter(opt.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      listFilter === opt.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Ver todos
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {recentMonthEntries.length === 0 ? (
            <div className="flex items-center gap-2.5 py-4 text-xs text-slate-500 dark:text-slate-400">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Nenhum lançamento registrado em {formatMonthLong(monthKey)}.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentMonthEntries.map((row) => {
                const isOverdue = !row.paid && row.kind !== 'income' && row.date < referenceDate;
                const isIncome = row.kind === 'income';
                const isInvoice = row.kind === 'invoice_payment';

                return (
                  <div
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {row.description}
                        {row.installmentTotal ? (
                          <span className="ml-1.5 font-mono text-xs font-normal text-slate-500 dark:text-slate-400">
                            ({row.installmentNumber}/{row.installmentTotal})
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        <span className={isOverdue ? 'text-rose-600 dark:text-rose-400 font-medium' : ''}>
                          {isIncome ? 'Receita · ' : isOverdue ? 'Vencido em ' : 'Vence '}
                          {formatShortDate(row.date)}
                        </span>
                        {row.paid
                          ? ' · Conciliado'
                          : row.source === 'card_invoice' &&
                              row.invoicePaidAmount !== undefined &&
                              row.invoicePaidAmount > 0
                            ? ` · Saldo restante (${money(row.invoicePaidAmount)} já pagos)`
                            : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isIncome
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {money(row.amount)}
                      </span>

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
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                        >
                          {row.invoicePaidAmount && row.invoicePaidAmount > 0
                            ? 'Pagar restante'
                            : 'Pagar / Adiantar'}
                        </button>
                      ) : !isInvoice ? (
                        <>
                          {!row.paid && (
                            <button
                              type="button"
                              onClick={() => onPayTransaction(row.id)}
                              aria-label={`Conciliar ${row.description}`}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                            >
                              Conciliar
                            </button>
                          )}
                          {row.transactionRef && (
                            <button
                              type="button"
                              onClick={() => onEditTransaction(row.transactionRef!)}
                              aria-label={`Editar ${row.description}`}
                              title="Editar lançamento"
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-100 transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteRow(row)}
                            aria-label={`Excluir ${row.description}`}
                            title="Excluir lançamento"
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 lg:col-span-5 space-y-5">
          {/* Accounts compact */}
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Contas</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Alterar saldo
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {accountSnapshots.map(({ account, balances }) => (
                <div key={account.id} className="flex items-baseline justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                    {account.name}
                  </span>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                    {money(balances.realizedBalance)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Cards compact */}
          <div className="border-t border-slate-100 dark:border-slate-800/80 pt-4">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCardIcon className="h-4 w-4 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Cartões</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cards')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Gerenciar
              </button>
            </div>
            {cardSummaries.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhum cartão cadastrado.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {cardSummaries.map(({ card, metrics, invoice }) => (
                  <div key={card.id} className="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate block">
                          {card.name}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                          Liberado {money(Math.max(0, metrics.availableLimit))}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                          {' '}
                          / {money(metrics.limit)}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white block">
                          {money(invoice.total)}
                        </span>
                        <span
                          className={`text-[11px] font-medium ${
                            invoice.status === 'paid'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {invoice.status === 'paid' ? 'Fatura paga' : 'Fatura do mês'}
                        </span>
                      </div>
                    </div>
                    <div
                      className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        className={`h-full rounded-full transition-all ${
                          metrics.utilizationPercent >= 80
                            ? 'bg-rose-500'
                            : metrics.utilizationPercent >= 50
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.min(100, metrics.utilizationPercent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Delete confirmation dialog from Overview */}
      {confirmDeleteRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="overview-delete-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3 id="overview-delete-title" className="text-base font-semibold text-slate-900 dark:text-white">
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
                  ({formatBRL(confirmDeleteRow.amount)}) faz parte de uma série recorrente ou parcelada. O que deseja excluir?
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
    </div>
  );
}
