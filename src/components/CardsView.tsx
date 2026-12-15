import { useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  CreditCard as CreditCardIcon,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppState,
  CardInvoiceSummary,
  CardPurchase,
  CreditCard,
  PaidInvoice,
} from '../types/finance';
import type { UpdateCardPayload } from '../store/useFinanceStore';
import { getCardInvoiceSummary, getCardMetrics } from '../utils/finance';
import { formatBRL, formatFullDate, formatMonthLong, formatShortDate } from '../utils/format';

interface CardsViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  selectedCardId: string | null;
  onSelectCard: (cardId: string) => void;
  onOpenNewPurchase: (cardId: string) => void;
  onEditPurchase: (purchase: CardPurchase) => void;
  onOpenPayInvoice: (invoice: CardInvoiceSummary) => void;
  onOpenAmortizeCard: (card: CreditCard) => void;
  onReopenInvoice: (cardId: string, invoiceMonth: string) => void;
  onReverseInvoicePayment: (paidInvoiceId: string) => void;
  onDeletePurchase: (purchaseId: string, deleteSeries: boolean) => void;
  onAddCard: (card: Omit<CreditCard, 'id'>) => void;
  onUpdateCard: (cardId: string, payload: UpdateCardPayload) => void;
  onDeleteCard: (cardId: string) => void;
}

export function CardsView({
  state,
  monthKey,
  referenceDate,
  selectedCardId,
  onSelectCard,
  onOpenNewPurchase,
  onEditPurchase,
  onOpenPayInvoice,
  onOpenAmortizeCard,
  onReopenInvoice,
  onReverseInvoicePayment,
  onDeletePurchase,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
}: CardsViewProps) {
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);
  const [confirmDeleteCard, setConfirmDeleteCard] = useState<CreditCard | null>(null);
  const [confirmDeletePurchase, setConfirmDeletePurchase] = useState<CardPurchase | null>(null);
  const [confirmReopenInvoice, setConfirmReopenInvoice] = useState<CardInvoiceSummary | null>(null);
  const [confirmReversePayment, setConfirmReversePayment] = useState<{
    record: PaidInvoice;
    cardName: string;
  } | null>(null);

  // Add / Edit card form state
  const [cardName, setCardName] = useState('');
  const [cardBrand, setCardBrand] = useState('Mastercard');
  const [cardLimit, setCardLimit] = useState('0');
  const [cardClosingDay, setCardClosingDay] = useState('25');
  const [cardDueDay, setCardDueDay] = useState('5');
  const [cardAccountId, setCardAccountId] = useState(state.accounts[0]?.id ?? '');

  const activeCard =
    state.cards.find((c) => c.id === selectedCardId) ?? state.cards[0] ?? null;

  const activeMetrics = activeCard
    ? getCardMetrics(activeCard, state.cardPurchases, state.paidInvoices)
    : null;
  const activeInvoice = activeCard
    ? getCardInvoiceSummary(
        activeCard,
        monthKey,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
      )
    : null;

  function openCreateCard() {
    setEditingCard(null);
    setCardName('');
    setCardBrand('Mastercard');
    setCardLimit('0');
    setCardClosingDay('25');
    setCardDueDay('5');
    setCardAccountId(state.accounts[0]?.id ?? '');
    setShowCardModal(true);
  }

  function openEditCard(card: CreditCard) {
    setEditingCard(card);
    setCardName(card.name);
    setCardBrand(card.brand);
    setCardLimit(String(card.limit).replace('.', ','));
    setCardClosingDay(String(card.closingDay));
    setCardDueDay(String(card.dueDay));
    const defaultExists = state.accounts.some((a) => a.id === card.defaultAccountId);
    setCardAccountId(defaultExists ? card.defaultAccountId : state.accounts[0]?.id || '');
    setShowCardModal(true);
  }

  function handleSaveCard(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = cardLimit.trim() === '' ? '0' : cardLimit.replace(/\./g, '').replace(',', '.');
    const parsedLimit = Number(cleaned);
    if (!cardName.trim() || !Number.isFinite(parsedLimit) || parsedLimit < 0) return;

    const resolvedAccId = state.accounts.some((a) => a.id === cardAccountId)
      ? cardAccountId
      : state.accounts[0]?.id || '';

    const payload = {
      name: cardName.trim(),
      brand: cardBrand.trim() || 'Mastercard',
      limit: parsedLimit,
      closingDay: Math.max(1, Math.min(28, parseInt(cardClosingDay, 10) || 25)),
      dueDay: Math.max(1, Math.min(28, parseInt(cardDueDay, 10) || 5)),
      defaultAccountId: resolvedAccId,
      color: editingCard?.color ?? '#10B981',
    };

    if (editingCard) {
      onUpdateCard(editingCard.id, payload);
    } else {
      onAddCard(payload);
    }
    setShowCardModal(false);
    setEditingCard(null);
  }

  return (
    <div className="space-y-6">
      {/* Credit Cards Selector Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {state.cards.map((card) => {
            const metrics = getCardMetrics(card, state.cardPurchases, state.paidInvoices);
            const isSelected = activeCard?.id === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectCard(card.id)}
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isSelected
                    ? 'border-emerald-600 dark:border-emerald-500/60 bg-emerald-50/70 dark:bg-emerald-500/12 text-slate-900 dark:text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <CreditCardIcon
                  className={`h-4 w-4 shrink-0 ${
                    isSelected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold whitespace-nowrap">{card.name}</p>
                  <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    Disp. {formatBRL(metrics.availableLimit)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={openCreateCard}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Adicionar Cartão
        </button>
      </div>

      {!activeCard ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-6 py-12 flex flex-col items-center text-center">
          <div className="fintech-card-surface mb-6 w-full max-w-xs aspect-[1.6/1] rounded-2xl border border-slate-700/70 p-5 flex flex-col justify-between text-left text-slate-200 shadow-lg">
            <div className="flex items-center justify-between">
              {/* EMV Chip */}
              <svg className="h-7 w-9 text-amber-300/80" viewBox="0 0 36 26" fill="none" aria-hidden="true">
                <rect x="1" y="1" width="34" height="24" rx="4" stroke="currentColor" strokeWidth="1.4" fill="currentColor" fillOpacity="0.15" />
                <path d="M12 1v24M24 1v24M1 13h34" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" />
              </svg>
              <span className="text-xs font-semibold tracking-wider text-amber-300/90">PLOÚTOS</span>
            </div>
            <div>
              <p className="font-mono text-sm tracking-[0.2em] text-slate-300">•••• •••• •••• 0000</p>
              <p className="mt-2 text-[11px] text-slate-400">Sem cartão cadastrado</p>
            </div>
          </div>

          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Nenhum cartão de crédito cadastrado
          </h2>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Cadastre seus cartões para controlar o limite disponível, lançar compras parceladas e gerar a fatura automaticamente nas despesas mensais.
          </p>
          <button
            type="button"
            onClick={openCreateCard}
            className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Cadastrar Primeiro Cartão
          </button>
        </section>
      ) : activeMetrics && activeInvoice ? (
        <>
          {/* Card Visual + Limit + Current Invoice Control Panel */}
          <section className="grid grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Physical Card Visual + Limit Status */}
            <div className="p-6 lg:col-span-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                {/* Metallic Credit Card Visual */}
                <div className="fintech-card-surface w-full sm:w-64 shrink-0 aspect-[1.62/1] rounded-xl border border-slate-700/80 p-4 flex flex-col justify-between text-slate-100">
                  <div className="flex items-center justify-between">
                    <svg className="h-6 w-8 text-amber-300/85" viewBox="0 0 36 26" fill="none" aria-hidden="true">
                      <rect x="1" y="1" width="34" height="24" rx="4" stroke="currentColor" strokeWidth="1.4" fill="currentColor" fillOpacity="0.16" />
                      <path d="M12 1v24M24 1v24M1 13h34" stroke="currentColor" strokeWidth="1" strokeOpacity="0.6" />
                    </svg>
                    <span className="text-[11px] font-semibold text-slate-300 tracking-wide">
                      {activeCard.brand}
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white truncate">{activeCard.name}</p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      Fecha dia {activeCard.closingDay} · Vence dia {activeCard.dueDay}
                    </p>
                  </div>
                </div>

                {/* Actions directly on the card */}
                <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenNewPurchase(activeCard.id)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Nova Compra
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAmortizeCard(activeCard)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-600/60 dark:border-emerald-500/50 bg-emerald-50/90 dark:bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
                  >
                    <Banknote className="h-3.5 w-3.5" aria-hidden="true" />
                    Pagamento Parcial
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditCard(activeCard)}
                      aria-label={`Editar cartão ${activeCard.name}`}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCard(activeCard)}
                      aria-label={`Excluir cartão ${activeCard.name}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    Limite comprometido (faturas abertas + parcelas futuras)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {activeMetrics.utilizationPercent.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      activeMetrics.utilizationPercent >= 80 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, activeMetrics.utilizationPercent)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Limite total</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatBRL(activeMetrics.limit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Em uso</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    {formatBRL(activeMetrics.usedLimit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Disponível</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      activeMetrics.availableLimit < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {formatBRL(activeMetrics.availableLimit)}
                  </p>
                  {activeMetrics.prepaidCredit > 0 && (
                    <p className="mt-0.5 font-mono text-[10px] tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatBRL(activeMetrics.prepaidCredit)} adiantado
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Invoice Summary & Reconciliation Action */}
            <div className="p-6 lg:col-span-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {activeInvoice.paidAmount > 0 && activeInvoice.total > 0
                      ? `Saldo restante · Fatura de ${formatMonthLong(monthKey)}`
                      : `Fatura de ${formatMonthLong(monthKey)}`}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      activeInvoice.status === 'paid'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : activeInvoice.status === 'overdue'
                          ? 'text-rose-600 dark:text-rose-400'
                          : activeInvoice.status === 'closed'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {activeInvoice.status === 'paid'
                      ? 'Paga e conciliada'
                      : activeInvoice.paidAmount > 0
                        ? 'Parcialmente paga'
                        : activeInvoice.status === 'overdue'
                          ? 'Fatura vencida'
                          : activeInvoice.status === 'closed'
                            ? 'Fechada — pronta para pagamento'
                            : activeInvoice.status === 'open'
                              ? 'Fatura em aberto'
                              : 'Sem lançamentos'}
                  </span>
                </div>

                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatBRL(activeInvoice.total)}
                </p>

                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                  Fechamento em {formatFullDate(activeInvoice.closingDate)} · Vencimento em{' '}
                  <strong className="font-medium text-slate-700 dark:text-slate-200">
                    {formatFullDate(activeInvoice.dueDate)}
                  </strong>
                </p>

                {activeInvoice.paidAmount > 0 && (
                  <div className="mt-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {activeInvoice.status === 'paid'
                          ? `Quitada (${formatBRL(activeInvoice.paidAmount)})`
                          : `Pago/adiantado: ${formatBRL(activeInvoice.paidAmount)} de ${formatBRL(activeInvoice.itemsTotal)}`}
                      </span>
                      {activeInvoice.itemsTotal > 0 && activeInvoice.total > 0 && (
                        <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {Math.min(
                            100,
                            Math.round((activeInvoice.paidAmount / activeInvoice.itemsTotal) * 100),
                          )}
                          % pago
                        </span>
                      )}
                    </div>

                    {activeInvoice.itemsTotal > 0 && activeInvoice.total > 0 && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-200"
                          style={{
                            width: `${Math.min(
                              100,
                              (activeInvoice.paidAmount / activeInvoice.itemsTotal) * 100,
                            )}%`,
                          }}
                        />
                      </div>
                    )}

                    {/* Individual partial / advance payment history */}
                    {activeInvoice.paidRecords.length > 0 && (
                      <div className="pt-1 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5">
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {activeInvoice.paidRecords.length === 1
                            ? 'Pagamento registrado'
                            : `Pagamentos registrados (${activeInvoice.paidRecords.length})`}
                        </p>
                        <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {activeInvoice.paidRecords.map((rec) => {
                            const accName =
                              state.accounts.find((a) => a.id === rec.accountId)?.name ??
                              'Conta corrente';
                            return (
                              <div
                                key={rec.id}
                                className="flex items-center justify-between gap-2 py-1 text-xs"
                              >
                                <span className="text-slate-600 dark:text-slate-300 truncate">
                                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                    {formatFullDate(rec.paidAt)}
                                  </span>{' '}
                                  · {accName}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                                    -{formatBRL(rec.amount)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmReversePayment({
                                        record: rec,
                                        cardName: activeInvoice.cardName,
                                      })
                                    }
                                    aria-label={`Estornar pagamento de ${formatBRL(rec.amount)}`}
                                    title="Estornar este pagamento"
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {activeInvoice.prepaidCredit > 0 && (
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                        Crédito antecipado disponível nesta fatura: {formatBRL(activeInvoice.prepaidCredit)} (abate novas compras automaticamente)
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800/80 pt-4">
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                  Você pode pagar o total ou amortizar qualquer valor parcial antes do vencimento para liberar limite na hora.
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {activeInvoice.paidAmount > 0 && (
                    <button
                      type="button"
                      onClick={() => setConfirmReopenInvoice(activeInvoice)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      {activeInvoice.paidRecords.length > 1
                        ? 'Estornar Tudo'
                        : 'Estornar Pagamento'}
                    </button>
                  )}
                  {activeInvoice.total > 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpenPayInvoice(activeInvoice)}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                    >
                      {activeInvoice.paidAmount > 0 ? 'Pagar Restante' : 'Pagar / Adiantar'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenAmortizeCard(activeCard)}
                      className="rounded-lg border border-emerald-600/60 dark:border-emerald-500/50 bg-emerald-50/90 dark:bg-emerald-500/12 px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
                    >
                      {activeMetrics.usedLimit > 0 ? 'Amortizar Cartão' : 'Adiantar Crédito'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Purchases inside this billing cycle */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Lançamentos na Fatura ({activeInvoice.items.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Cada compra reduz o limite disponível imediatamente e libera o saldo quando a fatura é paga
                </p>
              </div>
            </div>

            {activeInvoice.items.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  Nenhuma compra nesta fatura de {formatMonthLong(monthKey)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Registre compras à vista ou parceladas neste cartão para acompanhar o limite e gerar a fatura automaticamente.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 md:hidden">
                  {activeInvoice.items.map((item) => {
                    const cat = state.categories.find((c) => c.id === item.categoryId);
                    return (
                      <div key={item.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.description}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {formatShortDate(item.purchaseDate)} · {cat?.name ?? 'Outros'} ·{' '}
                              {item.installmentTotal
                                ? `${item.installmentNumber}/${item.installmentTotal}`
                                : item.recurrenceMode === 'fixed'
                                  ? 'Assinatura'
                                  : 'À vista'}
                            </p>
                          </div>
                          <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100 shrink-0">
                            {formatBRL(item.amount)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={activeInvoice.status === 'paid'}
                            onClick={() => onEditPurchase(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Editar
                          </button>
                          <button
                            type="button"
                            disabled={activeInvoice.status === 'paid'}
                            onClick={() => setConfirmDeletePurchase(item)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            Excluir
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <th className="py-3 pl-5 pr-3">Data compra</th>
                        <th className="py-3 px-3">Estabelecimento / Descrição</th>
                        <th className="py-3 px-3">Categoria</th>
                        <th className="py-3 px-3">Parcela</th>
                        <th className="py-3 px-3 text-right">Valor na fatura</th>
                        <th className="py-3 pl-3 pr-5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                      {activeInvoice.items.map((item) => {
                        const cat = state.categories.find((c) => c.id === item.categoryId);
                        return (
                          <tr
                            key={item.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="whitespace-nowrap py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                              {formatShortDate(item.purchaseDate)}
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-medium text-slate-900 dark:text-slate-100">
                                {item.description}
                              </p>
                              {item.installmentTotal && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                  Total da compra: {formatBRL(item.totalPurchaseAmount)}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap py-3 px-3 text-xs text-slate-600 dark:text-slate-300">
                              {cat?.name ?? 'Outros'}
                            </td>
                            <td className="whitespace-nowrap py-3 px-3 font-mono text-xs text-slate-600 dark:text-slate-400">
                              {item.installmentTotal
                                ? `${item.installmentNumber}/${item.installmentTotal}`
                                : item.recurrenceMode === 'fixed'
                                  ? 'Assinatura'
                                  : 'À vista'}
                            </td>
                            <td className="whitespace-nowrap py-3 px-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatBRL(item.amount)}
                            </td>
                            <td className="whitespace-nowrap py-3 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={activeInvoice.status === 'paid'}
                                  onClick={() => onEditPurchase(item)}
                                  aria-label={`Editar compra ${item.description}`}
                                  title="Editar compra"
                                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={activeInvoice.status === 'paid'}
                                  onClick={() => setConfirmDeletePurchase(item)}
                                  aria-label={`Excluir compra ${item.description}`}
                                  title="Excluir compra"
                                  className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-35 disabled:cursor-not-allowed"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}

      {/* Add / Edit Card Modal */}
      {showCardModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-card-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCardModal(false);
          }}
        >
          <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
              <h3 id="add-card-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingCard ? 'Editar Cartão de Crédito' : 'Novo Cartão de Crédito'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCardModal(false)}
                aria-label="Fechar modal de cartão"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveCard} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
              <div>
                <label htmlFor="card-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nome do cartão
                </label>
                <input
                  id="card-name"
                  type="text"
                  required
                  value={cardName}
                  onChange={(e) => setCardName(e.target.value)}
                  placeholder="Ex.: Nubank, Itaú Platinum, Inter"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="card-brand" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Bandeira
                  </label>
                  <input
                    id="card-brand"
                    type="text"
                    value={cardBrand}
                    onChange={(e) => setCardBrand(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="card-limit" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Limite total (R$)
                  </label>
                  <input
                    id="card-limit"
                    type="text"
                    inputMode="decimal"
                    required
                    value={cardLimit}
                    onChange={(e) => setCardLimit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="card-close" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Dia fechamento (1-28)
                  </label>
                  <input
                    id="card-close"
                    type="number"
                    min={1}
                    max={28}
                    value={cardClosingDay}
                    onChange={(e) => setCardClosingDay(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="card-due" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Dia vencimento (1-28)
                  </label>
                  <input
                    id="card-due"
                    type="number"
                    min={1}
                    max={28}
                    value={cardDueDay}
                    onChange={(e) => setCardDueDay(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="card-acc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Conta padrão para pagamento da fatura
                </label>
                <select
                  id="card-acc"
                  value={cardAccountId}
                  onChange={(e) => setCardAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              </div>
              <div className="shrink-0 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setShowCardModal(false)}
                  className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  {editingCard ? 'Salvar Alterações' : 'Salvar Cartão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Card Confirmation */}
      {confirmDeleteCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-card-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3 id="delete-card-title" className="text-base font-semibold text-slate-900 dark:text-white">
              Excluir cartão de crédito
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Excluir <strong className="text-slate-900 dark:text-slate-200">{confirmDeleteCard.name}</strong> também removerá as compras lançadas neste cartão. Deseja continuar?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteCard(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteCard(confirmDeleteCard.id);
                  setConfirmDeleteCard(null);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Excluir cartão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete purchase confirmation (single & installment series) */}
      {confirmDeletePurchase && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-purchase-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3 id="delete-purchase-title" className="text-base font-semibold text-slate-900 dark:text-white">
              {confirmDeletePurchase.seriesId ? 'Excluir compra parcelada' : 'Excluir compra do cartão'}
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {confirmDeletePurchase.seriesId ? (
                <>
                  <strong className="text-slate-900 dark:text-slate-200">
                    {confirmDeletePurchase.description}
                  </strong>{' '}
                  ({formatBRL(confirmDeletePurchase.amount)}) possui outras parcelas em faturas futuras.
                </>
              ) : (
                <>
                  Deseja apagar{' '}
                  <strong className="text-slate-900 dark:text-slate-200">
                    {confirmDeletePurchase.description}
                  </strong>{' '}
                  no valor de{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-200">
                    {formatBRL(confirmDeletePurchase.amount)}
                  </strong>
                  ?
                </>
              )}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {confirmDeletePurchase.seriesId ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onDeletePurchase(confirmDeletePurchase.id, false);
                      setConfirmDeletePurchase(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Excluir apenas esta parcela
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeletePurchase(confirmDeletePurchase.id, true);
                      setConfirmDeletePurchase(null);
                    }}
                    className="w-full rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Excluir todas as parcelas
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onDeletePurchase(confirmDeletePurchase.id, false);
                    setConfirmDeletePurchase(null);
                  }}
                  className="w-full rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
                >
                  Sim, apagar compra
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDeletePurchase(null)}
                className="w-full rounded-lg px-4 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Reopen / Reverse Paid Invoice Confirmation */}
      {confirmReopenInvoice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reopen-invoice-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmReopenInvoice(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3
              id="reopen-invoice-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Estornar pagamento da fatura?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              A fatura de{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {confirmReopenInvoice.cardName} ({formatMonthLong(confirmReopenInvoice.invoiceMonth)})
              </strong>{' '}
              no valor de{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-200">
                {formatBRL(confirmReopenInvoice.paidAmount || confirmReopenInvoice.itemsTotal)}
              </strong>{' '}
              voltará a ficar em aberto e o débito será removido da conta corrente.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReopenInvoice(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Manter paga
              </button>
              <button
                type="button"
                onClick={() => {
                  onReopenInvoice(confirmReopenInvoice.cardId, confirmReopenInvoice.invoiceMonth);
                  setConfirmReopenInvoice(null);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Sim, estornar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reverse Single Partial/Advance Payment Confirmation */}
      {confirmReversePayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reverse-single-payment-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmReversePayment(null);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3
              id="reverse-single-payment-title"
              className="text-base font-semibold text-slate-900 dark:text-white"
            >
              Estornar este pagamento?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              O pagamento de{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-200">
                {formatBRL(confirmReversePayment.record.amount)}
              </strong>{' '}
              feito em{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {formatFullDate(confirmReversePayment.record.paidAt)}
              </strong>{' '}
              na fatura de{' '}
              <strong className="text-slate-900 dark:text-slate-200">
                {confirmReversePayment.cardName} ({formatMonthLong(confirmReversePayment.record.invoiceMonth)})
              </strong>{' '}
              será removido da conta corrente e este valor voltará ao saldo em aberto da fatura.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReversePayment(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onReverseInvoicePayment(confirmReversePayment.record.id);
                  setConfirmReversePayment(null);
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
