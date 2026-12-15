import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { AppState, CardInvoiceSummary } from '../types/finance';
import { getAccountBalances, getCardMetrics } from '../utils/finance';
import {
  formatBRL,
  formatFullDate,
  formatMonthLong,
  getMonthKeyFromDate,
  roundCents,
} from '../utils/format';

interface PayInvoiceModalProps {
  invoice: CardInvoiceSummary | null;
  state: AppState;
  referenceDate: string;
  onClose: () => void;
  onConfirmPay: (
    cardId: string,
    invoiceMonth: string,
    accountId: string,
    paidAt: string,
    customAmount?: number,
  ) => Promise<void> | void;
}

function formatInputDecimal(value: number): string {
  return roundCents(value).toFixed(2).replace('.', ',');
}

function parseMoneyInput(raw: string): number {
  const trimmed = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!trimmed) return NaN;
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;
  const num = Number(normalized);
  return Number.isFinite(num) ? roundCents(num) : NaN;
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
  const [amountInput, setAmountInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!invoice) return;
    const defaultExists = state.accounts.some((a) => a.id === invoice.defaultAccountId);
    setAccountId(defaultExists ? invoice.defaultAccountId : state.accounts[0]?.id || '');
    setPaidAt(referenceDate);
    setAmountInput(formatInputDecimal(invoice.total));
    setSubmitting(false);
    setErrorMsg(null);
  }, [invoice, state.accounts, referenceDate]);

  if (!invoice) return null;

  const effectiveAccountId = state.accounts.some((a) => a.id === accountId)
    ? accountId
    : state.accounts[0]?.id || '';

  const selectedAccount = state.accounts.find((a) => a.id === effectiveAccountId);
  const card = state.cards.find((c) => c.id === invoice.cardId);

  const safePaidAt = /^\d{4}-\d{2}-\d{2}$/.test(paidAt) ? paidAt : referenceDate;
  const paymentMonthKey = getMonthKeyFromDate(safePaidAt);

  const parsedAmount = parseMoneyInput(amountInput);
  const remainingDue = roundCents(invoice.total);
  const isAmountValid =
    Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= remainingDue;
  const effectivePayAmount = isAmountValid ? parsedAmount : 0;
  const isPartialPayment = isAmountValid && effectivePayAmount < remainingDue;
  const remainingAfterPay = Math.max(0, roundCents(remainingDue - effectivePayAmount));
  const exceedsRemaining = Number.isFinite(parsedAmount) && parsedAmount > remainingDue;

  const accountBalance = selectedAccount
    ? getAccountBalances(selectedAccount, state, paymentMonthKey, referenceDate)
    : null;
  const cardMetrics = card
    ? getCardMetrics(card, state.cardPurchases, state.paidInvoices)
    : null;

  const balanceAfterPay = accountBalance
    ? roundCents(accountBalance.realizedBalance - effectivePayAmount)
    : 0;
  const limitAfterPay = cardMetrics
    ? roundCents(cardMetrics.availableLimit + effectivePayAmount)
    : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!invoice || submitting) return;
    if (!effectiveAccountId) {
      setErrorMsg('Cadastre ao menos uma conta corrente antes de pagar a fatura.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor válido maior que R$ 0,00 para o pagamento.');
      return;
    }
    if (parsedAmount > remainingDue) {
      setErrorMsg(
        `O valor não pode ultrapassar o saldo em aberto da fatura (${formatBRL(remainingDue)}).`,
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onConfirmPay(
        invoice.cardId,
        invoice.invoiceMonth,
        effectiveAccountId,
        safePaidAt,
        parsedAmount,
      );
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      let friendly =
        'Não foi possível concluir o pagamento da fatura. Verifique sua conexão e tente novamente.';
      if (raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string; path?: string };
          const stepLabel = parsed.path?.includes('paidInvoices')
            ? 'na baixa da fatura'
            : 'no débito da conta corrente';
          if (parsed.error && /permission/i.test(parsed.error)) {
            friendly = `Permissão recusada ${stepLabel}. Recarregue o aplicativo e tente novamente.`;
          } else if (parsed.error) {
            friendly = `Falha ${stepLabel}: ${parsed.error}`;
          }
        } catch {
          // keep default
        }
      } else if (raw) {
        friendly = raw;
      }
      setErrorMsg(friendly);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-invoice-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
          <h2 id="pay-invoice-title" className="text-base font-semibold text-slate-900 dark:text-white">
            Pagar ou Adiantar Fatura
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Fechar pagamento de fatura"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-40"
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
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatBRL(remainingDue)}
                </p>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Saldo em aberto
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Vencimento em {formatFullDate(invoice.dueDate)} · {invoice.items.length}{' '}
                {invoice.items.length === 1 ? 'lançamento' : 'lançamentos'}
                {invoice.paidAmount > 0
                  ? ` · ${formatBRL(invoice.paidAmount)} já pagos de ${formatBRL(invoice.itemsTotal)}`
                  : ''}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="pay-inv-amount"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Valor do pagamento (R$)
                </label>
                <div className="flex items-center gap-2.5 text-[11px]">
                  {remainingDue >= 2 && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setAmountInput(formatInputDecimal(remainingDue / 2));
                        setErrorMsg(null);
                      }}
                      className="font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Metade ({formatBRL(roundCents(remainingDue / 2))})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setAmountInput(formatInputDecimal(remainingDue));
                      setErrorMsg(null);
                    }}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    Saldo total
                  </button>
                </div>
              </div>
              <input
                id="pay-inv-amount"
                type="text"
                inputMode="decimal"
                required
                value={amountInput}
                disabled={submitting}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={formatInputDecimal(remainingDue)}
                className={`w-full rounded-lg border bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 ${
                  exceedsRemaining
                    ? 'border-rose-400 dark:border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
                    : 'border-slate-300 dark:border-slate-700 focus:border-emerald-500 focus:ring-emerald-500/20'
                }`}
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {exceedsRemaining ? (
                  <span className="text-rose-600 dark:text-rose-400 font-medium">
                    Valor acima do saldo em aberto ({formatBRL(remainingDue)}).
                  </span>
                ) : (
                  'Informe um valor menor para pagamento parcial ou antecipado — apenas o saldo restante fica para pagar.'
                )}
              </p>
            </div>

            <div>
              <label
                htmlFor="pay-inv-account"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Debitar da Conta Corrente
              </label>
              {state.accounts.length === 0 ? (
                <p className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                  Nenhuma conta corrente cadastrada. Cadastre uma conta na aba Contas Correntes para pagar esta fatura.
                </p>
              ) : (
                <select
                  id="pay-inv-account"
                  value={effectiveAccountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  disabled={submitting}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.institution})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label
                htmlFor="pay-inv-date"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Data do pagamento
              </label>
              <input
                id="pay-inv-date"
                type="date"
                required
                value={paidAt}
                disabled={submitting}
                onChange={(e) => setPaidAt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {accountBalance && cardMetrics && isAmountValid && (
              <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                  <span>Saldo restante na fatura após baixa</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      remainingAfterPay === 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {remainingAfterPay === 0
                      ? `${formatBRL(0)} (Quitada)`
                      : formatBRL(remainingAfterPay)}
                  </span>
                </div>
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
                  {isPartialPayment
                    ? `Adiantamento parcial: debita ${formatBRL(effectivePayAmount)} da conta em ${formatFullDate(safePaidAt)}, libera ${formatBRL(effectivePayAmount)} no limite e mantém apenas ${formatBRL(remainingAfterPay)} em aberto na fatura de ${formatMonthLong(invoice.invoiceMonth)}.`
                    : paymentMonthKey !== invoice.invoiceMonth
                      ? `O débito será registrado em ${formatFullDate(safePaidAt)} (${formatMonthLong(paymentMonthKey)}), reduzindo o saldo da conta hoje e quitando a fatura de ${formatMonthLong(invoice.invoiceMonth)}.`
                      : 'O pagamento debita o valor na conta corrente na data informada e libera o limite do cartão sem duplicar despesas.'}
                </p>
              </div>
            )}

            {errorMsg && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
              >
                {errorMsg}
              </p>
            )}
          </div>

          <div className="shrink-0 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || !effectiveAccountId || !isAmountValid}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Confirmando...
                </>
              ) : isPartialPayment ? (
                'Confirmar Pagamento Parcial'
              ) : (
                'Confirmar Pagamento'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
