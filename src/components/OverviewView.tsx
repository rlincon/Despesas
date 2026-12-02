import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Landmark,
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
  onSelectMonth,
  onNavigate,
  onOpenLaunch,
  onPayTransaction,
  onOpenPayInvoice,
  onDismissAlert,
}: OverviewViewProps) {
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
          className="rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-200/70">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
              <span>Alertas inteligentes de vencimentos ({alerts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="text-xs font-medium text-amber-900 hover:underline whitespace-nowrap"
            >
              Ver todas as contas do mês
            </button>
          </div>

          <ul className="divide-y divide-amber-200/60">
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
                            ? 'text-red-700'
                            : alert.severity === 'warning'
                              ? 'text-amber-800'
                              : 'text-amber-700'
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
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-medium text-slate-900 truncate">{alert.title}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{alert.detail}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {alert.amount !== undefined && (
                      <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {formatBRL(alert.amount)}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAlertAction(alert)}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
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
                      className="rounded p-1 text-slate-400 hover:bg-amber-100 hover:text-slate-700"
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

      {/* 4-Column KPI Strip (single elevation, hairline dividers) */}
      <section
        aria-label="Resumo financeiro do mês"
        className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="p-5">
          <p className="text-xs font-medium text-slate-500">Saldo atual em contas</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatBRL(totalRealizedBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Previsto fim do mês: {formatBRL(totalProjectedBalance)}
          </p>
        </div>

        <div className="p-5 sm:border-l sm:border-slate-200 lg:border-l-0">
          <p className="text-xs font-medium text-slate-500">Despesas do mês</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatBRL(totalDirectExpenses + totalCardInvoices)}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            A pagar: {formatBRL(totalPendingOutflows)}
          </p>
        </div>

        <div className="p-5 sm:border-t sm:border-slate-200 lg:border-t-0">
          <p className="text-xs font-medium text-slate-500">Faturas de cartão no mês</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-amber-700">
            {formatBRL(totalCardInvoices)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {state.cards.length} {state.cards.length === 1 ? 'cartão ativo' : 'cartões ativos'}
          </p>
        </div>

        <div className="p-5 sm:border-t sm:border-l sm:border-slate-200 lg:border-t-0 lg:border-l-0">
          <p className="text-xs font-medium text-slate-500">Resultado mensal ({formatMonthLong(monthKey)})</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              netMonthResult >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {formatBRL(netMonthResult, { signed: true })}
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Entradas: {formatBRL(totalIncomes)}
          </p>
        </div>
      </section>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 8 columns: Cash Flow Chart + Upcoming Payments */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Fluxo de Caixa Mensal</h2>
                <p className="text-xs text-slate-500">
                  Entradas, despesas diretas e faturas de cartão (inclui parcelas futuras previstas)
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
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

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Próximos Vencimentos do Mês</h2>
                <p className="text-xs text-slate-500">
                  Contas pendentes e faturas prontas para baixa e conciliação bancária
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                Abrir lançamentos
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {upcomingUnpaid.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <CheckCircle2 className="h-7 w-7 text-emerald-600 mb-2" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-800">
                  Nenhuma conta pendente em {formatMonthLong(monthKey)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Todos os lançamentos e faturas deste mês já foram conciliados.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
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
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {row.description}
                          {row.installmentTotal ? (
                            <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                              ({row.installmentNumber}/{row.installmentTotal})
                            </span>
                          ) : null}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <span className={isOverdue ? 'font-medium text-red-600' : ''}>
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
                        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                          {formatBRL(row.amount)}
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
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-700 transition-colors whitespace-nowrap"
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
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Contas Correntes</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('accounts')}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Conciliar
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {accountSnapshots.map(({ account, balances }) => (
                <div key={account.id} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800 truncate">
                      {account.name}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {formatBRL(balances.realizedBalance)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{account.institution}</span>
                    <span className="font-mono tabular-nums">
                      Previsto: {formatBRL(balances.projectedBalance)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Credit Cards */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCardIcon className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Cartões de Crédito</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cards')}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Gerenciar
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {cardSummaries.map(({ card, metrics, invoice }) => (
                <div key={card.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-800 truncate">{card.name}</span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {formatBRL(invoice.total)}
                    </span>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        metrics.utilizationPercent >= 80 ? 'bg-red-600' : 'bg-teal-600'
                      }`}
                      style={{ width: `${Math.min(100, metrics.utilizationPercent)}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Disponível:{' '}
                      <strong className="font-mono font-medium tabular-nums text-slate-700">
                        {formatBRL(metrics.availableLimit)}
                      </strong>
                    </span>
                    <span
                      className={
                        invoice.status === 'paid'
                          ? 'text-emerald-700 font-medium'
                          : invoice.status === 'overdue'
                            ? 'text-red-600 font-medium'
                            : 'text-slate-500'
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
              className="mt-4 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Lançar compra no cartão
            </button>
          </section>

          {/* Top Categories */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-slate-900">Maiores Categorias</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-xs font-medium text-teal-700 hover:underline"
              >
                Ver todas
              </button>
            </div>
            {categories.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">Nenhum gasto registrado neste mês.</p>
            ) : (
              <div className="space-y-3">
                {categories.map((cat) => (
                  <div key={cat.categoryId} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 truncate">{cat.name}</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatBRL(cat.amount)}{' '}
                        <span className="text-slate-400">({cat.sharePercent.toFixed(0)}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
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
