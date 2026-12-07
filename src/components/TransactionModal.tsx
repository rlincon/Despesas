import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Trash2, X } from 'lucide-react';
import type {
  BankAccount,
  CardPurchase,
  Category,
  CreditCard,
  PaidInvoice,
  RecurrenceMode,
  Transaction,
} from '../types/finance';
import type {
  AddCardPurchasePayload,
  AddTransactionPayload,
  UpdateCardPurchasePayload,
  UpdateTransactionPayload,
} from '../store/useFinanceStore';
import { computeInvoiceMonth, getCardMetrics } from '../utils/finance';
import {
  addMonthsToMonthKey,
  formatBRL,
  formatMonthLong,
  splitIntoInstallments,
} from '../utils/format';

export type LaunchMode = 'account_expense' | 'card_purchase' | 'income';

interface TransactionModalProps {
  open: boolean;
  initialMode?: LaunchMode;
  initialCardId?: string;
  editingTransaction?: Transaction | null;
  editingPurchase?: CardPurchase | null;
  defaultDate: string;
  categories: Category[];
  accounts: BankAccount[];
  cards: CreditCard[];
  cardPurchases: CardPurchase[];
  paidInvoices: PaidInvoice[];
  onClose: () => void;
  onAddTransaction: (payload: AddTransactionPayload) => Promise<unknown> | unknown;
  onUpdateTransaction: (txId: string, payload: UpdateTransactionPayload) => Promise<unknown> | unknown;
  onDeleteTransaction?: (txId: string, deleteSeries: boolean) => Promise<unknown> | unknown;
  onAddCardPurchase: (payload: AddCardPurchasePayload) => Promise<unknown> | unknown;
  onUpdateCardPurchase: (purchaseId: string, payload: UpdateCardPurchasePayload) => Promise<unknown> | unknown;
  onDeleteCardPurchase?: (purchaseId: string, deleteSeries: boolean) => Promise<unknown> | unknown;
  onAddCategory?: (category: Omit<Category, 'id'>) => Promise<Category> | Category | void;
}

export function TransactionModal({
  open,
  initialMode = 'account_expense',
  initialCardId,
  editingTransaction = null,
  editingPurchase = null,
  defaultDate,
  categories,
  accounts,
  cards,
  cardPurchases,
  paidInvoices,
  onClose,
  onAddTransaction,
  onUpdateTransaction,
  onDeleteTransaction,
  onAddCardPurchase,
  onUpdateCardPurchase,
  onDeleteCardPurchase,
  onAddCategory,
}: TransactionModalProps) {
  const isEditing = Boolean(editingTransaction || editingPurchase);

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
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const availableCategories = useMemo(
    () =>
      categories
        .filter((c) =>
          mode === 'income' ? c.kind === 'income' : c.kind === 'expense' && c.id !== 'cat-fatura',
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [categories, mode],
  );

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    setConfirmDeleteOpen(false);
    setQuickCatOpen(false);
    setQuickCatName('');
    setSubmitting(false);

    if (editingTransaction) {
      setMode(editingTransaction.kind === 'income' ? 'income' : 'account_expense');
      setDescription(editingTransaction.description);
      setAmountInput(String(editingTransaction.amount).replace('.', ','));
      setDate(editingTransaction.date);
      setCategoryId(editingTransaction.categoryId);
      setAccountId(editingTransaction.accountId);
      setPaid(editingTransaction.paid);
      setRecurrenceMode('single');
      setError('');
      return;
    }

    if (editingPurchase) {
      setMode('card_purchase');
      setDescription(editingPurchase.description);
      setAmountInput(String(editingPurchase.amount).replace('.', ','));
      setDate(editingPurchase.purchaseDate);
      setCategoryId(editingPurchase.categoryId);
      setCardId(editingPurchase.cardId);
      setRecurrenceMode('single');
      setError('');
      return;
    }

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
  }, [
    open,
    initialMode,
    initialCardId,
    editingTransaction,
    editingPurchase,
    defaultDate,
    accounts,
    cards,
  ]);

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
    if (isEditing || parsedAmount <= 0 || !date) return null;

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
  }, [
    isEditing,
    parsedAmount,
    date,
    mode,
    selectedCard,
    cardPurchases,
    paidInvoices,
    recurrenceMode,
    count,
    amountIsTotal,
  ]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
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
    if (!categoryId) {
      setError('Crie ou selecione uma categoria para este lançamento.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (editingTransaction) {
        if (!accountId) {
          setError('Selecione uma conta corrente.');
          return;
        }
        await onUpdateTransaction(editingTransaction.id, {
          description: description.trim(),
          amount: parsedAmount,
          date,
          categoryId,
          accountId,
          paid,
        });
        onClose();
        return;
      }

      if (editingPurchase) {
        await onUpdateCardPurchase(editingPurchase.id, {
          description: description.trim(),
          amount: parsedAmount,
          purchaseDate: date,
          categoryId,
        });
        onClose();
        return;
      }

      if (mode === 'card_purchase') {
        if (!selectedCard) {
          setError('Cadastre primeiro um cartão na aba Cartões de Crédito.');
          return;
        }
        await onAddCardPurchase({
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
          setError('Cadastre ou selecione uma conta corrente.');
          return;
        }
        await onAddTransaction({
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
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      setError(
        raw && !raw.startsWith('{')
          ? raw
          : 'Não foi possível salvar o lançamento no servidor. Verifique sua conexão e tente novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-launch-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex flex-col w-full sm:max-w-lg max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
        <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
          <h2 id="modal-launch-title" className="text-base font-semibold text-slate-900 dark:text-white">
            {isEditing ? 'Editar Lançamento' : 'Novo Lançamento'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de lançamento"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
          >
            <X className="h-5 w-5 sm:h-4 sm:w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
            {!isEditing && (
              <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 dark:bg-slate-900/90 p-1">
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
                    className={`rounded-md px-2 sm:px-3 py-2 text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap text-center ${
                      mode === tab.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="tx-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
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
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {!isEditing && recurrenceMode === 'installment' && amountIsTotal
                  ? 'Valor total (R$)'
                  : isEditing || recurrenceMode === 'single'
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
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                {mode === 'card_purchase' ? 'Data da compra' : 'Data de vencimento'}
              </label>
              <input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="tx-cat" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Categoria
                </label>
                {onAddCategory && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuickCatOpen((v) => !v);
                      setQuickCatName('');
                    }}
                    className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    Nova
                  </button>
                )}
              </div>

              {quickCatOpen && onAddCategory ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={quickCatName}
                    onChange={(e) => setQuickCatName(e.target.value)}
                    placeholder={mode === 'income' ? 'Ex.: Dividendos' : 'Ex.: Mercado'}
                    aria-label="Nome da nova categoria"
                    className="min-w-0 flex-1 rounded-lg border border-emerald-400 dark:border-emerald-500/60 bg-white dark:bg-slate-900 px-2.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const trimmed = quickCatName.trim();
                      if (!trimmed) return;
                      const kind = mode === 'income' ? 'income' : 'expense';
                      const created = await onAddCategory({
                        name: trimmed,
                        color: kind === 'income' ? '#10B981' : '#F59E0B',
                        budget: 0,
                        kind,
                      });
                      if (created && typeof created === 'object' && 'id' in created) {
                        setCategoryId(created.id);
                      }
                      setQuickCatName('');
                      setQuickCatOpen(false);
                      setError('');
                    }}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                  >
                    Criar
                  </button>
                </div>
              ) : (
                <select
                  id="tx-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  {availableCategories.length === 0 ? (
                    <option value="">
                      Nenhuma categoria de {mode === 'income' ? 'receita' : 'despesa'}
                    </option>
                  ) : (
                    availableCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))
                  )}
                </select>
              )}
            </div>

            {mode === 'card_purchase' ? (
              <div>
                <label htmlFor="tx-card" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cartão de Crédito
                </label>
                <select
                  id="tx-card"
                  disabled={Boolean(editingPurchase)}
                  value={cardId}
                  onChange={(e) => setCardId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none disabled:opacity-60"
                >
                  {cards.length === 0 ? (
                    <option value="">Nenhum cartão cadastrado</option>
                  ) : (
                    cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="tx-account" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Conta Corrente
                </label>
                <select
                  id="tx-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {accounts.length === 0 ? (
                    <option value="">Nenhuma conta cadastrada</option>
                  ) : (
                    accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}
          </div>

          {/* Repetition / Installment selector (creation only) */}
          {!isEditing && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Repetição / Parcelamento
                </span>
                <div className="grid grid-cols-3 sm:flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900/90 p-0.5">
                  {[
                    { id: 'single' as const, label: 'Única' },
                    { id: 'installment' as const, label: 'Parcelada' },
                    { id: 'fixed' as const, label: 'Fixa mensal' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRecurrenceMode(opt.id)}
                      className={`rounded-md px-2 sm:px-2.5 py-1.5 sm:py-1 text-xs font-medium transition-colors whitespace-nowrap text-center ${
                        recurrenceMode === opt.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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
                    <label
                      htmlFor="tx-repeat-count"
                      className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1"
                    >
                      {recurrenceMode === 'installment'
                        ? 'Número de parcelas'
                        : 'Repetir por quantos meses'}
                    </label>
                    <input
                      id="tx-repeat-count"
                      type="number"
                      min={2}
                      max={36}
                      value={repeatCount}
                      onChange={(e) => setRepeatCount(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>

                  {recurrenceMode === 'installment' && (
                    <div>
                      <span className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Cálculo das parcelas
                      </span>
                      <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900/90 p-0.5">
                        <button
                          type="button"
                          onClick={() => setAmountIsTotal(true)}
                          className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                            amountIsTotal
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Dividir total
                        </button>
                        <button
                          type="button"
                          onClick={() => setAmountIsTotal(false)}
                          className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                            !amountIsTotal
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          Valor por parcela
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {previewSummary && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
                  <p className="font-medium text-slate-800 dark:text-slate-200">{previewSummary.line1}</p>
                  <p>{previewSummary.line2}</p>
                </div>
              )}
            </div>
          )}

          {mode !== 'card_purchase' && (
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={paid}
                onChange={(e) => setPaid(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-emerald-600"
              />
              <span>
                {isEditing || recurrenceMode === 'single'
                  ? mode === 'income'
                    ? 'Já recebido e conciliado na conta'
                    : 'Já pago e conciliado na conta'
                  : 'Marcar apenas o 1º mês como pago/conciliado'}
              </span>
            </label>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
              {error}
            </p>
          )}

          {isEditing && confirmDeleteOpen && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 p-3.5 space-y-2.5">
              <p className="text-xs font-medium text-rose-800 dark:text-rose-200">
                {(editingTransaction?.seriesId || editingPurchase?.seriesId)
                  ? 'Este lançamento faz parte de uma série repetida/parcelada. Como deseja apagar?'
                  : `Tem certeza que deseja apagar ${mode === 'income' ? 'esta receita' : 'esta despesa'}?`}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {(editingTransaction?.seriesId || editingPurchase?.seriesId) ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingTransaction && onDeleteTransaction) {
                          onDeleteTransaction(editingTransaction.id, false);
                        } else if (editingPurchase && onDeleteCardPurchase) {
                          onDeleteCardPurchase(editingPurchase.id, false);
                        }
                        onClose();
                      }}
                      className="rounded-lg border border-rose-300 dark:border-rose-500/40 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-500/20 transition-colors"
                    >
                      Apenas este mês
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingTransaction && onDeleteTransaction) {
                          onDeleteTransaction(editingTransaction.id, true);
                        } else if (editingPurchase && onDeleteCardPurchase) {
                          onDeleteCardPurchase(editingPurchase.id, true);
                        }
                        onClose();
                      }}
                      className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                    >
                      Todas as parcelas/repetições
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (editingTransaction && onDeleteTransaction) {
                        onDeleteTransaction(editingTransaction.id, false);
                      } else if (editingPurchase && onDeleteCardPurchase) {
                        onDeleteCardPurchase(editingPurchase.id, false);
                      }
                      onClose();
                    }}
                    className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                  >
                    Sim, apagar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}

          </div>

          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
            {isEditing && ((editingTransaction && onDeleteTransaction) || (editingPurchase && onDeleteCardPurchase)) ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 px-3 py-2.5 sm:py-2 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Excluir
              </button>
            ) : (
              <span className="hidden sm:inline" />
            )}

            <div className="flex flex-1 sm:flex-initial items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={onClose}
                className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Salvando...
                  </>
                ) : isEditing ? (
                  'Salvar Alterações'
                ) : (
                  'Salvar Lançamento'
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
