import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type {
  BankAccount,
  Category,
  CreditCard,
  RecurrenceMode,
} from '../types/finance';
import type { AddCardPurchasePayload, AddTransactionPayload } from '../store/useFinanceStore';
import { computeInvoiceMonth, getCardMetrics } from '../utils/finance';
import { addMonthsToMonthKey, formatBRL, formatMonthLong, splitIntoInstallments } from '../utils/format';
import type { CardPurchase, PaidInvoice } from '../types/finance';

export type LaunchMode = 'account_expense' | 'card_purchase' | 'income';

interface TransactionModalProps {
  open: boolean;
  initialMode?: LaunchMode;
  initialCardId?: string;
  defaultDate: string;
  categories: Category[];
  accounts: BankAccount[];
  cards: CreditCard[];
  cardPurchases: CardPurchase[];
  paidInvoices: PaidInvoice[];
  onClose: () => void;
  onAddTransaction: (payload: AddTransactionPayload) => void;
  onAddCardPurchase: (payload: AddCardPurchasePayload) => void;
}

export function TransactionModal({
  open,
  initialMode = 'account_expense',
  initialCardId,
  defaultDate,
  categories,
  accounts,
  cards,
  cardPurchases,
  paidInvoices,
  onClose,
  onAddTransaction,
  onAddCardPurchase,
}: TransactionModalProps) {
  const [mode, setMode] = useState<LaunchMode>(initialMode);
  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [cardId, setCardId] = useState(initialCardId ?? cards[0]?.id ?? '');
  const [paid, setPaid] = useState(false);
  const [recurrenceMode, setRecurrenceMode] = useState<RecurrenceMode>('single');
  const [repeatCount, setRepeatCount] = useState('3');
  const [amountIsTotal, setAmountIsTotal] = useState(true);
  const [error, setError] = useState('');

  const availableCategories = useMemo(
    () =>
      categories.filter((c) =>
        mode === 'income' ? c.kind === 'income' : c.kind === 'expense' && c.id !== 'cat-fatura',
      ),
    [categories, mode],
  );

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setDescription('');
    setAmountInput('');
    setDate(defaultDate);
    setAccountId(accounts[0]?.id ?? '');
    setCardId(initialCardId ?? cards[0]?.id ?? '');
    setPaid(false);
    setRecurrenceMode('single');
    setRepeatCount('3');
    setAmountIsTotal(true);
    setError('');
  }, [open, initialMode, initialCardId, defaultDate, accounts, cards]);

  useEffect(() => {
    if (!availableCategories.some((c) => c.id === categoryId)) {
      setCategoryId(availableCategories[0]?.id ?? '');
    }
  }, [availableCategories, categoryId]);

  const parsedAmount = useMemo(() => {
    const cleaned = amountInput.replace(/\./g, '').replace(',', '.').trim();
    const val = Number(cleaned);
    return Number.isFinite(val) ? val : 0;
  }, [amountInput]);

  const count = Math.max(2, Math.min(36, parseInt(repeatCount, 10) || 2));
  const selectedCard = cards.find((c) => c.id === cardId);

  const previewSummary = useMemo(() => {
    if (parsedAmount <= 0 || !date) return null;

    if (mode === 'card_purchase' && selectedCard) {
      const firstInv = computeInvoiceMonth(date, selectedCard);
      const metrics = getCardMetrics(selectedCard, cardPurchases, paidInvoices);
      if (recurrenceMode === 'single') {
        return {
          line1: `Entra na fatura de ${formatMonthLong(firstInv)} (${selectedCard.name}).`,
          line2: `Limite disponível após compra: ${formatBRL(metrics.availableLimit - parsedAmount)}.`,
        };
      }
      const parts =
        recurrenceMode === 'installment' && amountIsTotal
          ? splitIntoInstallments(parsedAmount, count)
          : Array.from({ length: count }, () => parsedAmount);
      const totalCommitted = parts.reduce((a, b) => a + b, 0);
      const lastInv = addMonthsToMonthKey(firstInv, count - 1);
      return {
        line1: `${count}x de ${formatBRL(parts[0])} · faturas de ${formatMonthLong(firstInv)} até ${formatMonthLong(lastInv)}.`,
        line2: `Compromete ${formatBRL(totalCommitted)} do limite agora (restará ${formatBRL(metrics.availableLimit - totalCommitted)}).`,
      };
    }

    if (recurrenceMode !== 'single') {
      const parts =
        recurrenceMode === 'installment' && amountIsTotal
          ? splitIntoInstallments(parsedAmount, count)
          : Array.from({ length: count }, () => parsedAmount);
      const lastMonth = addMonthsToMonthKey(date.slice(0, 7), count - 1);
      return {
        line1:
          recurrenceMode === 'installment'
            ? `Serão lançadas ${count} parcelas de ${formatBRL(parts[0])} até ${formatMonthLong(lastMonth)}.`
            : `Lançamento repetido automaticamente por ${count} meses (${formatBRL(parts[0])}/mês) até ${formatMonthLong(lastMonth)}.`,
        line2: 'Você não precisará lançar manualmente nos próximos meses.',
      };
    }

    return null;
  }, [parsedAmount, date, mode, selectedCard, cardPurchases, paidInvoices, recurrenceMode, count, amountIsTotal]);

  if (!open) return null;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!description.trim()) {
      setError('Informe uma descrição para o lançamento.');
      return;
    }
    if (parsedAmount <= 0) {
      setError('Informe um valor maior que zero.');
      return;
    }
    if (!date) {
      setError('Selecione uma data válida.');
      return;
    }

    if (mode === 'card_purchase') {
      if (!selectedCard) {
        setError('Cadastre ou selecione um cartão de crédito.');
        return;
      }
      onAddCardPurchase({
        cardId: selectedCard.id,
        description: description.trim(),
        amount: parsedAmount,
        purchaseDate: date,
        categoryId,
        recurrenceMode,
        installments: recurrenceMode === 'single' ? 1 : count,
        amountIsTotal: recurrenceMode === 'installment' ? amountIsTotal : false,
      });
    } else {
      if (!accountId) {
        setError('Selecione uma conta corrente.');
        return;
      }
      onAddTransaction({
        kind: mode === 'income' ? 'income' : 'expense',
        description: description.trim(),
        amount: parsedAmount,
        date,
        categoryId,
        accountId,
        paid,
        recurrenceMode,
        repeatCount: recurrenceMode === 'single' ? 1 : count,
        amountIsTotal: recurrenceMode === 'installment' ? amountIsTotal : false,
      });
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-launch-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="modal-launch-title" className="text-base font-semibold text-slate-900">
            Novo Lançamento
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de novo lançamento"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {/* Segmented mode selector */}
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'account_expense' as const, label: 'Despesa Conta' },
              { id: 'card_purchase' as const, label: 'Compra Cartão' },
              { id: 'income' as const, label: 'Receita' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setMode(tab.id);
                  setError('');
                }}
                className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  mode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="tx-desc" className="block text-xs font-medium text-slate-700 mb-1">
                Descrição
              </label>
              <input
                id="tx-desc"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  mode === 'card_purchase'
                    ? 'Ex.: Supermercado, Passagem, Notebook'
                    : mode === 'income'
                      ? 'Ex.: Salário, Freelance, Reembolso'
                      : 'Ex.: Aluguel, Conta de Luz, Curso de Inglês'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-700 mb-1">
                {recurrenceMode === 'installment' && amountIsTotal
                  ? 'Valor total (R$)'
                  : recurrenceMode === 'single'
                    ? 'Valor (R$)'
                    : 'Valor mensal (R$)'}
              </label>
              <input
                id="tx-amount"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-slate-700 mb-1">
                {mode === 'card_purchase' ? 'Data da compra' : 'Data de vencimento'}
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>

            <div>
              <label htmlFor="tx-cat" className="block text-xs font-medium text-slate-700 mb-1">
                Categoria
              </label>
              <select
                id="tx-cat"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              >
                {availableCategories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {mode === 'card_purchase' ? (
              <div>
                <label htmlFor="tx-card" className="block text-xs font-medium text-slate-700 mb-1">
                  Cartão de Crédito
                </label>
                <select
                  id="tx-card"
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                >
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="tx-account" className="block text-xs font-medium text-slate-700 mb-1">
                  Conta Corrente
                </label>
                <select
                  id="tx-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Repetition / Installment selector */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Repetição / Parcelamento</span>
              <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                {[
                  { id: 'single' as const, label: 'Única' },
                  { id: 'installment' as const, label: 'Parcelada' },
                  { id: 'fixed' as const, label: 'Fixa mensal' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRecurrenceMode(opt.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      recurrenceMode === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {recurrenceMode !== 'single' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="tx-repeat-count" className="block text-xs font-medium text-slate-600 mb-1">
                    {recurrenceMode === 'installment' ? 'Número de parcelas' : 'Repetir por quantos meses'}
                  </label>
                  <input
                    id="tx-repeat-count"
                    type="number"
                    min={2}
                    max={36}
                    value={repeatCount}
                    onChange={(e) => setRepeatCount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>

                {recurrenceMode === 'installment' && (
                  <div>
                    <span className="block text-xs font-medium text-slate-600 mb-1">
                      Cálculo das parcelas
                    </span>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setAmountIsTotal(true)}
                        className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                          amountIsTotal ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Dividir total
                      </button>
                      <button
                        type="button"
                        onClick={() => setAmountIsTotal(false)}
                        className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                          !amountIsTotal ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        Valor por parcela
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {mode !== 'card_purchase' && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={paid}
                  onChange={(e) => setPaid(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>
                  {recurrenceMode === 'single'
                    ? mode === 'income'
                      ? 'Já recebido e conciliado na conta'
                      : 'Já pago e conciliado na conta'
                    : 'Marcar apenas o 1º mês como pago/conciliado'}
                </span>
              </label>
            )}

            {previewSummary && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 space-y-0.5">
                <p className="font-medium text-slate-800">{previewSummary.line1}</p>
                <p>{previewSummary.line2}</p>
              </div>
            )}
          </div>

          {error && (
            <p className="text-xs font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors"
            >
              Salvar Lançamento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
