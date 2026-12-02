import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Eye,
  EyeOff,
  Landmark,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  AppState,
  CardInvoiceSummary,
  NavTab,
  SmartAlert,
} from '../types/finance';
import {
  getAccountBalances,
  getCardInvoiceSummary,
  getCardMetrics,
  getCategoryBreakdown,
  getMonthLedgerRows,
  getMonthlyCashFlowSeries,
} from '../utils/finance';
import { formatBRL, formatMonthLong, formatShortDate } from '../utils/format';
import { MonthlyCashFlowChart } from './charts/CashFlowCharts';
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
  onPayTransaction,
  onOpenPayInvoice,
  onDismissAlert,
}: OverviewViewProps) {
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

  const cashFlowSeries = getMonthlyCashFlowSeries(state, monthKey, referenceDate, 2, 3);
  const categories = getCategoryBreakdown(state, monthKey, referenceDate, 'competencia').slice(0, 5);

  const cardSummaries = state.cards.map((card) => ({
    card,
    metrics: getCardMetrics(card, state.cardPurchases, state.paidInvoices),
    invoice: getCardInvoiceSummary(card, monthKey, state.cardPurchases, state.paidInvoices, referenceDate),
  }));

  const upcomingUnpaid = ledger
    .filter((r) => (r.kind === 'expense' || r.kind === 'invoice_payment') && !r.paid)
    .slice(0, 5);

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
              <span>Alertas inteligentes de vencimentos ({alerts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-amber-900 dark:text-amber-300 hover:underline whitespace-nowrap"
            >
              Ver todas as contas do mês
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
                        ? 'Pagar agora'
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

      {/* Executive Fintech Hero Balance & Quick Actions */}
      <section
        aria-label="Resumo financeiro do mês"
        className="rounded-2xl border border-slate-200 dark:border-slate-800 fintech-hero-surface overflow-hidden"
      >
        <div className="p-6 sm:p-7 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Saldo disponível em contas · {formatMonthLong(monthKey)}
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

            <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="font-mono text-3xl sm:text-4xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-white">
                {money(totalRealizedBalance)}
              </p>
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                Previsto fim do mês:{' '}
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

          {/* Quick Financial Actions */}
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

        {/* 4-Column Metric Strip integrated with single elevation & hairline dividers */}
        <div className="grid grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800/90 border-t border-slate-200 dark:border-slate-800/90 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x bg-white/60 dark:bg-[#0D1321]/70">
          <div className="px-6 py-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">Entradas no mês</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              {money(totalIncomes)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-500">
              Receitas previstas e conciliadas
            </p>
          </div>

          <div className="px-6 py-4 sm:border-l sm:border-slate-200 dark:sm:border-slate-800/90 lg:border-l-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Despesas do mês</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {money(totalDirectExpenses + totalCardInvoices)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
              A pagar: {money(totalPendingOutflows)}
            </p>
          </div>

          <div className="px-6 py-4 sm:border-t sm:border-slate-200 dark:sm:border-slate-800/90 lg:border-t-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Faturas de cartão</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
              {money(totalCardInvoices)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {state.cards.length} {state.cards.length === 1 ? 'cartão ativo' : 'cartões ativos'}
            </p>
          </div>

          <div className="px-6 py-4 sm:border-t sm:border-l sm:border-slate-200 dark:sm:border-slate-800/90 lg:border-t-0 lg:border-l-0">
            <p className="text-xs text-slate-500 dark:text-slate-400">Resultado líquido</p>
            <p
              className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                netMonthResult >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {money(netMonthResult, { signed: true })}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Balanço mensal ({formatMonthLong(monthKey)})
            </p>
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 columns: Cash Flow Chart + Upcoming Payments */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Fluxo de Caixa Mensal
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Entradas, despesas diretas e faturas de cartão (inclui parcelas futuras previstas)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Relatórios detalhados
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <MonthlyCashFlowChart
              data={cashFlowSeries}
              selectedMonthKey={monthKey}
              onSelectMonth={onSelectMonth}
            />
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Próximos Vencimentos do Mês
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Contas pendentes e faturas prontas para baixa e conciliação bancária
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Abrir lançamentos
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {upcomingUnpaid.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400 mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                  Nenhuma conta pendente em {formatMonthLong(monthKey)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Todos os lançamentos e faturas deste mês já foram conciliados ou ainda não há despesas registradas.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {upcomingUnpaid.map((row) => {
                  const account = state.accounts.find((a) => a.id === row.accountId);
                  const category = state.categories.find((c) => c.id === row.categoryId);
                  const isOverdue = row.date < referenceDate;

                  return (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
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
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className={isOverdue ? 'font-medium text-rose-600 dark:text-rose-400' : ''}>
                            {isOverdue ? 'Vencido em ' : 'Vence '}
                            {formatShortDate(row.date)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{category?.name ?? 'Despesa'}</span>
                          <span aria-hidden="true">·</span>
                          <span>{account?.name ?? 'Conta'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {money(row.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (row.source === 'card_invoice' && row.cardId && row.invoiceMonth) {
                              const card = state.cards.find((c) => c.id === row.cardId);
                              if (card) {
                                onOpenPayInvoice(
                                  getCardInvoiceSummary(
                                    card,
                                    row.invoiceMonth,
                                    state.cardPurchases,
                                    state.paidInvoices,
                                    referenceDate,
                                  ),
                                );
                              }
                            } else {
                              onPayTransaction(row.id);
                            }
                          }}
                          aria-label={`Pagar ${row.description}`}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                        >
                          {row.source === 'card_invoice' ? 'Pagar fatura' : 'Conciliar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right 4 columns: Accounts, Credit Cards & Top Categories */}
        <div className="space-y-6 lg:col-span-4">
          {/* Checking Accounts */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Contas Correntes</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
              >
                Alterar saldo
              </button>
            </div>
            {accountSnapshots.length === 0 ? (
              <p className="py-3 text-xs text-slate-500 dark:text-slate-400">
                Nenhuma conta cadastrada. Adicione sua primeira conta corrente.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {accountSnapshots.map(({ account, balances }) => (
                  <div key={account.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                        {account.name}
                      </span>
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                        {money(balances.realizedBalance)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span>{account.institution}</span>
                      <span className="font-mono tabular-nums">
                        Previsto: {money(balances.projectedBalance)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Credit Cards */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCardIcon className="h-4 w-4 text-amber-500 dark:text-amber-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Cartões de Crédito</h2>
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
              <div className="space-y-3">
                <div className="fintech-card-surface rounded-xl border border-slate-700/60 p-4 text-slate-200">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Cartão de Crédito</span>
                    <span className="font-mono">•••• 0000</span>
                  </div>
                  <p className="mt-4 text-xs text-slate-300 leading-relaxed">
                    Adicione seu cartão para acompanhar limite disponível e faturas mensais.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('cards')}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Cadastrar cartão
                </button>
              </div>
            ) : (
              <>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {cardSummaries.map(({ card, metrics, invoice }) => (
                    <div key={card.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                          {card.name}
                        </span>
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-white">
                          {money(invoice.total)}
                        </span>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${
                            metrics.utilizationPercent >= 80 ? 'bg-rose-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, metrics.utilizationPercent)}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          Disponível:{' '}
                          <strong className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                            {money(metrics.availableLimit)}
                          </strong>
                        </span>
                        <span
                          className={
                            invoice.status === 'paid'
                              ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                              : invoice.status === 'overdue'
                                ? 'text-rose-600 dark:text-rose-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {invoice.status === 'paid'
                            ? 'Fatura paga'
                            : invoice.status === 'empty'
                              ? 'Sem fatura'
                              : `Vence ${formatShortDate(invoice.dueDate)}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onOpenLaunch('card_purchase')}
                  className="mt-4 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Lançar compra no cartão
                </button>
              </>
            )}
          </section>

          {/* Top Categories */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Maiores Categorias</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Ver todas
              </button>
            </div>
            {categories.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                Nenhum gasto registrado neste mês.
              </p>
            ) : (
              <div className="space-y-3">
                {categories.map((cat) => (
                  <div key={cat.categoryId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {cat.name}
                      </span>
                      <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {money(cat.amount)}{' '}
                        <span className="text-slate-400 dark:text-slate-500">
                          ({cat.sharePercent.toFixed(0)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.min(100, cat.sharePercent)}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
