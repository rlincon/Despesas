import { useState } from 'react';
import { CheckCircle2, CreditCard as CreditCardIcon, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type { AppState, CardInvoiceSummary, CardPurchase, CreditCard } from '../types/finance';
import { getCardInvoiceSummary, getCardMetrics } from '../utils/finance';
import { formatBRL, formatFullDate, formatMonthLong, formatShortDate } from '../utils/format';

interface CardsViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  selectedCardId: string | null;
  onSelectCard: (cardId: string) => void;
  onOpenNewPurchase: (cardId: string) => void;
  onOpenPayInvoice: (invoice: CardInvoiceSummary) => void;
  onReopenInvoice: (cardId: string, invoiceMonth: string) => void;
  onDeletePurchase: (purchaseId: string, deleteSeries: boolean) => void;
  onAddCard: (card: Omit<CreditCard, 'id'>) => void;
}

export function CardsView({
  state,
  monthKey,
  referenceDate,
  selectedCardId,
  onSelectCard,
  onOpenNewPurchase,
  onOpenPayInvoice,
  onReopenInvoice,
  onDeletePurchase,
  onAddCard,
}: CardsViewProps) {
  const [showAddCard, setShowAddCard] = useState(false);
  const [confirmDeletePurchase, setConfirmDeletePurchase] = useState<CardPurchase | null>(null);

  // Add card form state
  const [newName, setNewName] = useState('');
  const [newBrand, setNewBrand] = useState('Mastercard');
  const [newLimit, setNewLimit] = useState('5000');
  const [newClosingDay, setNewClosingDay] = useState('25');
  const [newDueDay, setNewDueDay] = useState('5');
  const [newAccountId, setNewAccountId] = useState(state.accounts[0]?.id ?? '');

  const activeCard =
    state.cards.find((c) => c.id === selectedCardId) ?? state.cards[0] ?? null;

  const activeMetrics = activeCard
    ? getCardMetrics(activeCard, state.cardPurchases, state.paidInvoices)
    : null;
  const activeInvoice = activeCard
    ? getCardInvoiceSummary(activeCard, monthKey, state.cardPurchases, state.paidInvoices, referenceDate)
    : null;

  function handleCreateCard(e: React.FormEvent) {
    e.preventDefault();
    const parsedLimit = Number(newLimit.replace(/\./g, '').replace(',', '.'));
    if (!newName.trim() || !Number.isFinite(parsedLimit) || parsedLimit <= 0) return;
    onAddCard({
      name: newName.trim(),
      brand: newBrand.trim() || 'Mastercard',
      limit: parsedLimit,
      closingDay: Math.max(1, Math.min(28, parseInt(newClosingDay, 10) || 25)),
      dueDay: Math.max(1, Math.min(28, parseInt(newDueDay, 10) || 5)),
      defaultAccountId: newAccountId || state.accounts[0]?.id || '',
      color: '#0F766E',
    });
    setNewName('');
    setShowAddCard(false);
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
                    ? 'border-teal-700 bg-teal-50/50 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <CreditCardIcon
                  className={`h-4 w-4 shrink-0 ${isSelected ? 'text-teal-700' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold whitespace-nowrap">{card.name}</p>
                  <p className="font-mono text-xs tabular-nums text-slate-500">
                    Disp. {formatBRL(metrics.availableLimit)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowAddCard(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Adicionar Cartão
        </button>
      </div>

      {activeCard && activeMetrics && activeInvoice ? (
        <>
          {/* Card Limit & Current Invoice Control Panel */}
          <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white lg:grid-cols-12 lg:divide-x lg:divide-y-0">
            {/* Limit Status */}
            <div className="p-6 lg:col-span-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">{activeCard.name}</h2>
                  <p className="text-xs text-slate-500">
                    {activeCard.brand} · Fecha dia {activeCard.closingDay} · Vence dia {activeCard.dueDay}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenNewPurchase(activeCard.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Nova Compra
                </button>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="text-slate-500">
                    Limite comprometido (faturas abertas + parcelas futuras)
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {activeMetrics.utilizationPercent.toFixed(1)}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-200 ${
                      activeMetrics.utilizationPercent >= 80 ? 'bg-red-600' : 'bg-teal-700'
                    }`}
                    style={{ width: `${Math.min(100, activeMetrics.utilizationPercent)}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Limite total</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900">
                    {formatBRL(activeMetrics.limit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Em uso</p>
                  <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-amber-700">
                    {formatBRL(activeMetrics.usedLimit)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Disponível</p>
                  <p
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      activeMetrics.availableLimit < 0 ? 'text-red-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatBRL(activeMetrics.availableLimit)}
                  </p>
                </div>
              </div>
            </div>

            {/* Invoice Summary & Reconciliation Action */}
            <div className="p-6 lg:col-span-6 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500">
                    Fatura de {formatMonthLong(monthKey)}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      activeInvoice.status === 'paid'
                        ? 'text-emerald-700'
                        : activeInvoice.status === 'overdue'
                          ? 'text-red-600'
                          : activeInvoice.status === 'closed'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                    }`}
                  >
                    {activeInvoice.status === 'paid'
                      ? 'Paga e conciliada'
                      : activeInvoice.status === 'overdue'
                        ? 'Fatura vencida'
                        : activeInvoice.status === 'closed'
                          ? 'Fechada — pronta para pagamento'
                          : activeInvoice.status === 'open'
                            ? 'Fatura em aberto'
                            : 'Sem lançamentos'}
                  </span>
                </div>

                <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-slate-900">
                  {formatBRL(activeInvoice.total)}
                </p>

                <p className="mt-1.5 text-xs text-slate-500">
                  Fechamento em {formatFullDate(activeInvoice.closingDate)} · Vencimento em{' '}
                  <strong className="font-medium text-slate-700">
                    {formatFullDate(activeInvoice.dueDate)}
                  </strong>
                </p>

                {activeInvoice.paidRecord && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Paga em {formatFullDate(activeInvoice.paidRecord.paidAt)} via{' '}
                      {state.accounts.find((a) => a.id === activeInvoice.paidRecord?.accountId)?.name ??
                        'Conta corrente'}
                    </span>
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-500 max-w-xs">
                  Esta fatura entra automaticamente nas Despesas Mensais para conciliação bancária sem duplicar seus gastos.
                </p>

                {activeInvoice.status === 'paid' ? (
                  <button
                    type="button"
                    onClick={() => onReopenInvoice(activeCard.id, monthKey)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Estornar Pagamento
                  </button>
                ) : activeInvoice.total > 0 ? (
                  <button
                    type="button"
                    onClick={() => onOpenPayInvoice(activeInvoice)}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    Pagar Fatura
                  </button>
                ) : null}
              </div>
            </div>
          </section>

          {/* Purchases inside this billing cycle */}
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Lançamentos na Fatura ({activeInvoice.items.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Cada compra reduz o limite disponível imediatamente e libera o saldo quando a fatura é paga
                </p>
              </div>
            </div>

            {activeInvoice.items.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Nenhuma compra nesta fatura de {formatMonthLong(monthKey)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Registre compras à vista ou parceladas neste cartão para acompanhar o limite e gerar a fatura automaticamente.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                      <th className="py-3 pl-5 pr-3">Data compra</th>
                      <th className="py-3 px-3">Estabelecimento / Descrição</th>
                      <th className="py-3 px-3">Categoria</th>
                      <th className="py-3 px-3">Parcela</th>
                      <th className="py-3 px-3 text-right">Valor na fatura</th>
                      <th className="py-3 pl-3 pr-5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {activeInvoice.items.map((item) => {
                      const cat = state.categories.find((c) => c.id === item.categoryId);
                      return (
                        <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="whitespace-nowrap py-3 pl-5 pr-3 font-mono text-xs tabular-nums text-slate-600">
                            {formatShortDate(item.purchaseDate)}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-medium text-slate-900">{item.description}</p>
                            {item.installmentTotal && (
                              <p className="text-xs text-slate-500 font-mono tabular-nums">
                                Total da compra: {formatBRL(item.totalPurchaseAmount)}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 text-xs text-slate-600">
                            {cat?.name ?? 'Outros'}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 font-mono text-xs text-slate-600">
                            {item.installmentTotal
                              ? `${item.installmentNumber}/${item.installmentTotal}`
                              : item.recurrenceMode === 'fixed'
                                ? 'Assinatura'
                                : 'À vista'}
                          </td>
                          <td className="whitespace-nowrap py-3 px-3 text-right font-mono text-sm font-semibold tabular-nums text-slate-900">
                            {formatBRL(item.amount)}
                          </td>
                          <td className="whitespace-nowrap py-3 pl-3 pr-5 text-right">
                            <button
                              type="button"
                              disabled={activeInvoice.status === 'paid'}
                              onClick={() => {
                                if (item.seriesId) setConfirmDeletePurchase(item);
                                else onDeletePurchase(item.id, false);
                              }}
                              aria-label={`Excluir compra ${item.description}`}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {/* Add Card Modal */}
      {showAddCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-card-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="add-card-title" className="text-base font-semibold text-slate-900">
                Novo Cartão de Crédito
              </h3>
              <button
                type="button"
                onClick={() => setShowAddCard(false)}
                aria-label="Fechar cadastro de cartão"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateCard} className="space-y-4 px-6 py-5">
              <div>
                <label htmlFor="card-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nome do cartão
                </label>
                <input
                  id="card-name"
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex.: Inter Black, C6 Carbon"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="card-brand" className="block text-xs font-medium text-slate-700 mb-1">
                    Bandeira
                  </label>
                  <input
                    id="card-brand"
                    type="text"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="card-limit" className="block text-xs font-medium text-slate-700 mb-1">
                    Limite total (R$)
                  </label>
                  <input
                    id="card-limit"
                    type="text"
                    required
                    value={newLimit}
                    onChange={(e) => setNewLimit(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="card-close" className="block text-xs font-medium text-slate-700 mb-1">
                    Dia fechamento (1-28)
                  </label>
                  <input
                    id="card-close"
                    type="number"
                    min={1}
                    max={28}
                    value={newClosingDay}
                    onChange={(e) => setNewClosingDay(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="card-due" className="block text-xs font-medium text-slate-700 mb-1">
                    Dia vencimento (1-28)
                  </label>
                  <input
                    id="card-due"
                    type="number"
                    min={1}
                    max={28}
                    value={newDueDay}
                    onChange={(e) => setNewDueDay(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="card-acc" className="block text-xs font-medium text-slate-700 mb-1">
                  Conta padrão para pagamento da fatura
                </label>
                <select
                  id="card-acc"
                  value={newAccountId}
                  onChange={(e) => setNewAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddCard(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Salvar Cartão
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete purchase series confirmation */}
      {confirmDeletePurchase && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-purchase-title"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="delete-purchase-title" className="text-base font-semibold text-slate-900">
              Excluir compra parcelada
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              <strong>{confirmDeletePurchase.description}</strong> possui outras parcelas em faturas futuras.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  onDeletePurchase(confirmDeletePurchase.id, false);
                  setConfirmDeletePurchase(null);
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Excluir apenas esta parcela
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeletePurchase(confirmDeletePurchase.id, true);
                  setConfirmDeletePurchase(null);
                }}
                className="w-full rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Excluir todas as parcelas
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeletePurchase(null)}
                className="w-full rounded-lg px-4 py-1.5 text-xs font-medium text-slate-500"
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
