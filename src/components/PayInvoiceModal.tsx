import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { AppState, CardInvoiceSummary } from '../types/finance';
import { getAccountBalances, getCardMetrics } from '../utils/finance';
import { formatBRL, formatFullDate, formatMonthLong } from '../utils/format';

interface PayInvoiceModalProps {
  invoice: CardInvoiceSummary | null;
  state: AppState;
  referenceDate: string;
  onClose: () => void;
  onConfirmPay: (cardId: string, invoiceMonth: string, accountId: string, paidAt: string) => void;
}

export function PayInvoiceModal({
  invoice,
  state,
  referenceDate,
  onClose,
  onConfirmPay,
}: PayInvoiceModalProps) {
  const [accountId, setAccountId] = useState('');
  const [paidAt, setPaidAt] = useState(referenceDate);

  useEffect(() => {
    if (!invoice) return;
    setAccountId(invoice.defaultAccountId || state.accounts[0]?.id || '');
    setPaidAt(referenceDate);
  }, [invoice, state.accounts, referenceDate]);

  if (!invoice) return null;

  const selectedAccount = state.accounts.find((a) => a.id === accountId);
  const card = state.cards.find((c) => c.id === invoice.cardId);

  const accountBalance = selectedAccount
    ? getAccountBalances(selectedAccount, state, invoice.invoiceMonth, referenceDate)
    : null;
  const cardMetrics = card
    ? getCardMetrics(card, state.cardPurchases, state.paidInvoices)
    : null;

  const balanceAfterPay = accountBalance ? accountBalance.realizedBalance - invoice.total : 0;
  const limitAfterPay = cardMetrics ? cardMetrics.availableLimit + invoice.total : 0;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice || !accountId) return;
    onConfirmPay(invoice.cardId, invoice.invoiceMonth, accountId, paidAt);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-invoice-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
          <h2 id="pay-invoice-title" className="text-base font-semibold text-slate-900 dark:text-white">
            Pagar Fatura do Cartão
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar pagamento de fatura"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {invoice.cardName} · {formatMonthLong(invoice.invoiceMonth)}
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatBRL(invoice.total)}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Vencimento em {formatFullDate(invoice.dueDate)} · {invoice.items.length}{' '}
              {invoice.items.length === 1 ? 'lançamento' : 'lançamentos'}
            </p>
          </div>

          <div>
            <label htmlFor="pay-inv-account" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Debitar da Conta Corrente
            </label>
            <select
              id="pay-inv-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
            >
              {state.accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.institution})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pay-inv-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Data do pagamento
            </label>
            <input
              id="pay-inv-date"
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          {accountBalance && cardMetrics && (
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Saldo atual da conta após pagamento</span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    balanceAfterPay < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatBRL(balanceAfterPay)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>Limite disponível no cartão após baixa</span>
                <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatBRL(limitAfterPay)}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                O pagamento concilia automaticamente a saída na conta corrente e libera o limite do cartão sem duplicar despesas.
              </p>
            </div>
          )}

          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 sm:flex-initial rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              Confirmar Pagamento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
