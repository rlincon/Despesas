import { useMemo, useState } from 'react';
import {
  Check,
  CreditCard as CreditCardIcon,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppState, CardInvoiceSummary, MonthLedgerRow } from '../types/finance';
import { getCardInvoiceSummary, getMonthLedgerRows } from '../utils/finance';
import { formatBRL, formatMonthLong, formatShortDate } from '../utils/format';
import type { LaunchMode } from './TransactionModal';

type LedgerFilter = 'all' | 'pending' | 'paid' | 'income';

interface ExpensesViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  onOpenLaunch: (mode: LaunchMode) => void;
  onTogglePaid: (txId: string) => void;
  onDeleteTransaction: (txId: string, deleteSeries: boolean) => void;
  onOpenPayInvoice: (invoice: CardInvoiceSummary) => void;
  onReopenInvoice: (cardId: string, invoiceMonth: string) => void;
  onGoToCard: (cardId: string) => void;
}

export function ExpensesView({
  state,
  monthKey,
  referenceDate,
  onOpenLaunch,
  onTogglePaid,
  onDeleteTransaction,
  onOpenPayInvoice,
  onReopenInvoice,
  onGoToCard,
}: ExpensesViewProps) {
  const [filter, setFilter] = useState<LedgerFilter>('all');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<MonthLedgerRow | null>(null);

  const allRows = useMemo(
    () => getMonthLedgerRows(state, monthKey, referenceDate),
    [state, monthKey, referenceDate],
  );

  const filteredRows = useMemo(() => {
    return allRows.filter((row) => {
      if (filter === 'pending' && (row.paid || row.kind === 'income')) return false;
      if (filter === 'paid' && !row.paid) return false;
      if (filter === 'income' && row.kind !== 'income') return false;
      if (categoryFilter !== 'all' && row.categoryId !== categoryFilter) return false;
      if (accountFilter !== 'all' && row.accountId !== accountFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const catName = state.categories.find((c) => c.id === row.categoryId)?.name.toLowerCase() ?? '';
        if (!row.description.toLowerCase().includes(q) && !catName.includes(q)) return false;
      }
      return true;
    });
  }, [allRows, filter, categoryFilter, accountFilter, search, state.categories]);

  const totals = useMemo(() => {
    let incomes = 0;
    let directExpenses = 0;
    let invoices = 0;
    let paidOutflows = 0;
    let pendingOutflows = 0;

    for (const r of allRows) {
      if (r.kind === 'income') {
        incomes += r.amount;
      } else if (r.kind === 'expense') {
        directExpenses += r.amount;
        if (r.paid) paidOutflows += r.amount;
        else pendingOutflows += r.amount;
      } else if (r.kind === 'invoice_payment') {
        invoices += r.amount;
        if (r.paid) paidOutflows += r.amount;
        else pendingOutflows += r.amount;
      }
    }

    return {
      incomes,
      directExpenses,
      invoices,
      paidOutflows,
      pendingOutflows,
      net: incomes - directExpenses - invoices,
    };
  }, [allRows]);

  function getStatusLabel(row: MonthLedgerRow): { text: string; className: string } {
    if (row.paid) {
      return { text: 'Conciliado', className: 'text-emerald-700 font-medium' };
    }
    if (row.source === 'card_invoice') {
      if (row.invoiceStatus === 'overdue') {
        return { text: 'Fatura vencida', className: 'text-red-600 font-medium' };
      }
      if (row.invoiceStatus === 'closed') {
        return { text: 'Fatura fechada', className: 'text-amber-700 font-medium' };
      }
      return { text: 'Fatura aberta', className: 'text-slate-600' };
    }
    if (row.kind === 'income') {
      return { text: 'Previsto', className: 'text-slate-500' };
    }
    if (row.date < referenceDate) {
      return { text: 'Vencido', className: 'text-red-600 font-medium' };
    }
    if (row.date === referenceDate) {
      return { text: 'Vence hoje', className: 'text-amber-700 font-medium' };
    }
    return { text: 'A pagar', className: 'text-slate-600' };
  }

  return (
    <div className="space-y-6">
      {/* Month Totals Strip */}
      <section className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-slate-500">Entradas no mês</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-emerald-700">
            +{formatBRL(totals.incomes)}
          </p>
        </div>
        <div className="p-4 border-l border-slate-200 lg:border-l-0">
          <p className="text-xs text-slate-500">Despesas diretas</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
            -{formatBRL(totals.directExpenses)}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500">Faturas de cartão</p>
          <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-amber-700">
            -{formatBRL(totals.invoices)}
          </p>
        </div>
        <div className="p-4 border-l border-slate-200 lg:border-l-0">
          <p className="text-xs text-slate-500">Conciliado · Pendente</p>
          <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-slate-900">
            <span className="text-emerald-700">{formatBRL(totals.paidOutflows)}</span>
            <span className="mx-1.5 text-slate-300">/</span>
            <span className="text-slate-600">{formatBRL(totals.pendingOutflows)}</span>
          </p>
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'all' as const, label: 'Todos' },
              { id: 'pending' as const, label: 'A Pagar' },
              { id: 'paid' as const, label: 'Conciliados' },
              { id: 'income' as const, label: 'Receitas' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar lançamento..."
                aria-label="Buscar lançamento por descrição ou categoria"
                className="w-48 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por categoria"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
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
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">Todas contas</option>
              {state.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Ledger Table */}
        {filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">
              Nenhum lançamento encontrado em {formatMonthLong(monthKey)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ajuste os filtros ou registre uma nova despesa ou receita neste mês.
            </p>
            <button
              type="button"
              onClick={() => onOpenLaunch('account_expense')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Novo Lançamento
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 pl-5 pr-3">Data</th>
                  <th className="py-3 px-3">Descrição</th>
                  <th className="py-3 px-3">Categoria</th>
                  <th className="py-3 px-3">Conta</th>
                  <th className="py-3 px-3">Situação</th>
                  <th className="py-3 px-3 text-right">Valor</th>
                  <th className="py-3 pl-3 pr-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredRows.map((row) => {
                  const category = state.categories.find((c) => c.id === row.categoryId);
                  const account = state.accounts.find((a) => a.id === row.accountId);
                  const status = getStatusLabel(row);
                  const isInvoice = row.kind === 'invoice_payment';

                  return (
                    <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="whitespace-nowrap py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-600">
                        {formatShortDate(row.date)}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          {isInvoice && (
                            <CreditCardIcon className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                          )}
                          <span className="font-medium text-slate-900">
                            {row.description}
                            {row.installmentTotal ? (
                              <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                                ({row.installmentNumber}/{row.installmentTotal})
                              </span>
                            ) : null}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          {row.source === 'card_invoice' && row.cardId ? (
                            <>
                              <span>
                                {row.invoiceItemCount}{' '}
                                {row.invoiceItemCount === 1 ? 'compra no crédito' : 'compras no crédito'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => onGoToCard(row.cardId!)}
                                className="text-teal-700 hover:underline"
                              >
                                Ver detalhes da fatura
                              </button>
                            </>
                          ) : row.recurrenceMode === 'fixed' ? (
                            <span>Recorrente mensal</span>
                          ) : row.recurrenceMode === 'installment' ? (
                            <span>Parcelado</span>
                          ) : isInvoice ? (
                            <span>Pagamento de fatura conciliado</span>
                          ) : (
                            <span>Lançamento único</span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap py-3 px-3 text-xs text-slate-600">
                        {category?.name ?? 'Outros'}
                      </td>

                      <td className="whitespace-nowrap py-3 px-3 text-xs text-slate-600">
                        {account?.name ?? '—'}
                      </td>

                      <td className={`whitespace-nowrap py-3 px-3 text-xs ${status.className}`}>
                        {status.text}
                      </td>

                      <td
                        className={`whitespace-nowrap py-3 px-3 text-right font-mono text-sm font-semibold tabular-nums ${
                          row.kind === 'income' ? 'text-emerald-700' : 'text-slate-900'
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
                              className="rounded-md border border-teal-700 bg-teal-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-teal-800 transition-colors"
                            >
                              Pagar fatura
                            </button>
                          ) : isInvoice && row.cardId && row.invoiceMonth ? (
                            <button
                              type="button"
                              onClick={() => onReopenInvoice(row.cardId!, row.invoiceMonth!)}
                              aria-label={`Estornar pagamento de ${row.description}`}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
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
                                    ? 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                    : 'border-slate-300 bg-white text-slate-800 hover:border-teal-600 hover:text-teal-700'
                                }`}
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                                {row.paid ? 'Desfazer' : 'Conciliar'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (row.seriesId) {
                                    setConfirmDeleteRow(row);
                                  } else {
                                    onDeleteTransaction(row.id, false);
                                  }
                                }}
                                aria-label={`Excluir ${row.description}`}
                                className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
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

      {/* Series delete confirmation dialog */}
      {confirmDeleteRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-series-title"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="delete-series-title" className="text-base font-semibold text-slate-900">
              Excluir lançamento repetido
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              <strong>{confirmDeleteRow.description}</strong> faz parte de uma série recorrente ou parcelada. O que deseja excluir?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteTransaction(confirmDeleteRow.id, false);
                  setConfirmDeleteRow(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Excluir apenas este mês
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTransaction(confirmDeleteRow.id, true);
                  setConfirmDeleteRow(null);
                }}
                className="w-full rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Excluir todas as parcelas/repetições
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteRow(null)}
                className="w-full rounded-lg px-4 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800"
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
