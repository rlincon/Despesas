import { useEffect, useMemo, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { AppState, CardInvoiceSummary, CreditCard } from '../types/finance';
import {
  computeInvoiceMonth,
  getAccountBalances,
  getCardInvoiceSummary,
  getCardMetrics,
  planCardAmortization,
} from '../utils/finance';
import {
  formatBRL,
  formatFullDate,
  formatMonthLong,
  formatMonthShort,
  getMonthKeyFromDate,
  roundCents,
} from '../utils/format';

export type PayCardTarget =
  | { mode: 'invoice'; invoice: CardInvoiceSummary }
  | { mode: 'amortize'; card: CreditCard; defaultInvoiceMonth?: string };

interface PayInvoiceModalProps {
  target: PayCardTarget | null;
  state: AppState;
  referenceDate: string;
  onClose: () => void;
  onConfirmAmortize: (
    cardId: string,
    amount: number,
    accountId: string,
    paidAt: string,
    targetInvoiceMonth?: string,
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
  target,
  state,
  referenceDate,
  onClose,
  onConfirmAmortize,
}: PayInvoiceModalProps) {
  const [accountId, setAccountId] = useState('');
  const [paidAt, setPaidAt] = useState(referenceDate);
  const [amountInput, setAmountInput] = useState('');
  const [allocationMode, setAllocationMode] = useState<'auto' | 'specific'>('auto');
  const [specificMonth, setSpecificMonth] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const card = useMemo(() => {
    if (!target) return null;
    if (target.mode === 'amortize') {
      return state.cards.find((c) => c.id === target.card.id) ?? target.card;
    }
    return state.cards.find((c) => c.id === target.invoice.cardId) ?? null;
  }, [target, state.cards]);

  // All open invoice months for this card (sorted oldest-first) + active billing cycle
  const openInvoiceOptions = useMemo(() => {
    if (!card) return [];
    const monthSet = new Set<string>();
    for (const p of state.cardPurchases) {
      if (p.cardId === card.id && /^\d{4}-\d{2}$/.test(p.invoiceMonth)) {
        monthSet.add(p.invoiceMonth);
      }
    }
    const activeCycle = computeInvoiceMonth(referenceDate, card);
    monthSet.add(activeCycle);
    if (target?.mode === 'invoice') {
      monthSet.add(target.invoice.invoiceMonth);
    } else if (target?.mode === 'amortize' && target.defaultInvoiceMonth) {
      monthSet.add(target.defaultInvoiceMonth);
    }

    return Array.from(monthSet)
      .sort((a, b) => a.localeCompare(b))
      .map((mk) =>
        getCardInvoiceSummary(card, mk, state.cardPurchases, state.paidInvoices, referenceDate),
      )
      .filter((s) => s.total > 0 || s.invoiceMonth === activeCycle || (target?.mode === 'invoice' && s.invoiceMonth === target.invoice.invoiceMonth));
  }, [card, state.cardPurchases, state.paidInvoices, referenceDate, target]);

  useEffect(() => {
    if (!target || !card) return;
    const defaultExists = state.accounts.some((a) => a.id === card.defaultAccountId);
    setAccountId(defaultExists ? card.defaultAccountId : state.accounts[0]?.id || '');
    setPaidAt(referenceDate);
    setSubmitting(false);
    setErrorMsg(null);

    if (target.mode === 'invoice') {
      setAllocationMode('specific');
      setSpecificMonth(target.invoice.invoiceMonth);
      setAmountInput(formatInputDecimal(target.invoice.total));
    } else {
      setAllocationMode('auto');
      const fallbackMonth =
        target.defaultInvoiceMonth || computeInvoiceMonth(referenceDate, card);
      setSpecificMonth(fallbackMonth);
      setAmountInput('');
    }
  }, [target, card, state.accounts, referenceDate]);

  if (!target || !card) return null;

  const isAmortizeMode = target.mode === 'amortize';
  const effectiveAccountId = state.accounts.some((a) => a.id === accountId)
    ? accountId
    : state.accounts[0]?.id || '';

  const selectedAccount = state.accounts.find((a) => a.id === effectiveAccountId);
  const safePaidAt = /^\d{4}-\d{2}-\d{2}$/.test(paidAt) ? paidAt : referenceDate;
  const paymentMonthKey = getMonthKeyFromDate(safePaidAt);

  const cardMetrics = getCardMetrics(card, state.cardPurchases, state.paidInvoices);
  const activeSpecificMonth =
    specificMonth ||
    (target.mode === 'invoice'
      ? target.invoice.invoiceMonth
      : computeInvoiceMonth(safePaidAt, card));

  const specificInvoiceSummary = getCardInvoiceSummary(
    card,
    activeSpecificMonth,
    state.cardPurchases,
    state.paidInvoices,
    referenceDate,
  );

  const parsedAmount = parseMoneyInput(amountInput);
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= 100000000;
  const effectivePayAmount = isAmountValid ? parsedAmount : 0;

  const amortizationSteps = isAmountValid
    ? planCardAmortization(
        card,
        effectivePayAmount,
        safePaidAt,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
        allocationMode === 'specific' ? activeSpecificMonth : undefined,
      )
    : [];

  const accountBalance = selectedAccount
    ? getAccountBalances(selectedAccount, state, paymentMonthKey, referenceDate)
    : null;

  const balanceAfterPay = accountBalance
    ? roundCents(accountBalance.realizedBalance - effectivePayAmount)
    : 0;
  const limitAfterPay = roundCents(cardMetrics.availableLimit + effectivePayAmount);
  const usedAfterPay = Math.max(0, roundCents(cardMetrics.usedLimit - effectivePayAmount));

  const referenceTargetAmount =
    allocationMode === 'specific' && specificInvoiceSummary.total > 0
      ? specificInvoiceSummary.total
      : cardMetrics.usedLimit;

  const isFullCardPayoff =
    isAmountValid && cardMetrics.usedLimit > 0 && effectivePayAmount === cardMetrics.usedLimit;
  const isFullSpecificInvoice =
    allocationMode === 'specific' &&
    isAmountValid &&
    specificInvoiceSummary.total > 0 &&
    effectivePayAmount === specificInvoiceSummary.total;
  const isPartialPayment = isAmountValid && !isFullCardPayoff && !isFullSpecificInvoice;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!target || !card || submitting) return;
    if (!effectiveAccountId) {
      setErrorMsg('Cadastre ao menos uma conta corrente antes de pagar o cartão.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setErrorMsg('Informe um valor válido maior que R$ 0,00 para amortizar ou pagar.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await onConfirmAmortize(
        card.id,
        parsedAmount,
        effectiveAccountId,
        safePaidAt,
        allocationMode === 'specific' ? activeSpecificMonth : undefined,
      );
      onClose();
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      let friendly =
        'Não foi possível concluir o pagamento no cartão. Verifique sua conexão e tente novamente.';
      if (raw.startsWith('{')) {
        try {
          const parsed = JSON.parse(raw) as { error?: string; path?: string };
          const stepLabel = parsed.path?.includes('paidInvoices')
            ? 'na baixa do cartão'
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
            {isAmortizeMode ? 'Pagamento Parcial / Amortizar' : 'Pagar ou Adiantar Fatura'}
          </h2>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Fechar pagamento de cartão"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-40"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
            {/* Card / Invoice Context Summary */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-4 py-3.5">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {card.name}
                {allocationMode === 'specific'
                  ? ` · Fatura de ${formatMonthLong(activeSpecificMonth)}`
                  : ' · Saldo total do cartão'}
              </p>

              <div className="mt-2 grid grid-cols-2 gap-3">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {allocationMode === 'specific' ? 'Saldo desta fatura' : 'Total em uso'}
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                    {formatBRL(
                      allocationMode === 'specific'
                        ? specificInvoiceSummary.total
                        : cardMetrics.usedLimit,
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Limite disponível agora
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                      cardMetrics.availableLimit <= 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatBRL(cardMetrics.availableLimit)}
                  </p>
                </div>
              </div>

              {allocationMode === 'specific' && specificInvoiceSummary.paidAmount > 0 && (
                <p className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                  {formatBRL(specificInvoiceSummary.paidAmount)} já pagos de{' '}
                  {formatBRL(specificInvoiceSummary.itemsTotal)} em compras nesta fatura
                </p>
              )}
              {allocationMode === 'auto' && cardMetrics.usedLimit > 0 && (
                <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                  Escolha qualquer valor para amortizar agora, liberar limite imediato e reduzir suas faturas.
                </p>
              )}
            </div>

            {/* Amount Input — User chooses ANY amount to amortize or prepay */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="pay-inv-amount"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Quanto deseja pagar / amortizar agora (R$)
                </label>
                {referenceTargetAmount > 0 && (
                  <div className="flex items-center gap-2.5 text-[11px]">
                    {referenceTargetAmount >= 2 && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => {
                          setAmountInput(formatInputDecimal(referenceTargetAmount / 2));
                          setErrorMsg(null);
                        }}
                        className="font-medium text-slate-500 dark:text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline whitespace-nowrap"
                      >
                        Metade ({formatBRL(roundCents(referenceTargetAmount / 2))})
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => {
                        setAmountInput(formatInputDecimal(referenceTargetAmount));
                        setErrorMsg(null);
                      }}
                      className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      {allocationMode === 'specific' ? 'Saldo da fatura' : 'Quitar tudo'}
                    </button>
                  </div>
                )}
              </div>

              <input
                id="pay-inv-amount"
                type="text"
                inputMode="decimal"
                autoFocus={isAmortizeMode}
                required
                value={amountInput}
                disabled={submitting}
                onChange={(e) => {
                  setAmountInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Ex.: 150,00 ou 19,90"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:font-normal focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Você pode digitar qualquer valor (ex.: R$ 150,00 para liberar limite ou R$ 19,90 para cobrir uma cobrança).
              </p>
            </div>

            {/* Allocation Rule: Automatic FIFO across card vs Specific Invoice */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Onde abater este pagamento
              </span>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setAllocationMode('auto')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    allocationMode === 'auto'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Automático (cartão)
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setAllocationMode('specific')}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    allocationMode === 'specific'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  Fatura específica
                </button>
              </div>

              {allocationMode === 'specific' && (
                <select
                  aria-label="Selecionar fatura para abater"
                  value={activeSpecificMonth}
                  disabled={submitting}
                  onChange={(e) => setSpecificMonth(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {openInvoiceOptions.map((opt) => (
                    <option key={opt.invoiceMonth} value={opt.invoiceMonth}>
                      {formatMonthLong(opt.invoiceMonth)} —{' '}
                      {opt.total > 0
                        ? `${formatBRL(opt.total)} em aberto`
                        : 'Sem saldo em aberto (crédito antecipado)'}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Account & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pay-inv-account"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Debitar da Conta
                </label>
                {state.accounts.length === 0 ? (
                  <p className="rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    Cadastre uma conta corrente primeiro.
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
                        {acc.name}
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
            </div>

            {/* Live Amortization & Limit Simulation */}
            {accountBalance && isAmountValid && amortizationSteps.length > 0 && (
              <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Como será aplicado no cartão
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-1">
                    {amortizationSteps.map((step) => (
                      <div
                        key={step.invoiceMonth}
                        className="flex items-center justify-between gap-2 py-1.5"
                      >
                        <span className="text-slate-700 dark:text-slate-300">
                          {formatMonthShort(step.invoiceMonth)}
                          <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {step.isPrepaidCredit
                              ? '· Crédito antecipado'
                              : step.newRemaining === 0
                                ? '· Quitada'
                                : `· Restam ${formatBRL(step.newRemaining)}`}
                          </span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                          -{formatBRL(step.appliedAmount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Limite disponível após pagamento</span>
                    <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {formatBRL(limitAfterPay)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Total em uso no cartão após baixa</span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                      {formatBRL(usedAfterPay)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                    <span>Saldo da conta após débito ({formatFullDate(safePaidAt)})</span>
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
                </div>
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
