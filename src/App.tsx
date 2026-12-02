import { useMemo, useState } from 'react';
import { AccountsView } from './components/AccountsView';
import { CardsView } from './components/CardsView';
import { ExpensesView } from './components/ExpensesView';
import { Layout } from './components/Layout';
import { OverviewView } from './components/OverviewView';
import { PayInvoiceModal } from './components/PayInvoiceModal';
import { ReportsView } from './components/ReportsView';
import { TransactionModal, type LaunchMode } from './components/TransactionModal';
import { useFinanceStore } from './store/useFinanceStore';
import type { CardInvoiceSummary, NavTab, SmartAlert } from './types/finance';
import { getCardInvoiceSummary, getDueDateAlerts } from './utils/finance';
import { addMonthsToMonthKey, buildClampedDate, formatFullDate, getMonthKeyFromDate } from './utils/format';

export default function App() {
  const store = useFinanceStore();
  const { state, referenceDate } = store;

  const currentMonthKey = getMonthKeyFromDate(referenceDate);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(
    state.cards[0]?.id ?? null,
  );

  // Modals state
  const [launchOpen, setLaunchOpen] = useState(false);
  const [launchMode, setLaunchMode] = useState<LaunchMode>('account_expense');
  const [launchCardId, setLaunchCardId] = useState<string | undefined>(undefined);
  const [invoiceToPay, setInvoiceToPay] = useState<CardInvoiceSummary | null>(null);

  const alerts = useMemo(
    () => getDueDateAlerts(state, referenceDate),
    [state, referenceDate],
  );

  const defaultLaunchDate = useMemo(() => {
    if (monthKey === currentMonthKey) return referenceDate;
    return buildClampedDate(monthKey, 10);
  }, [monthKey, currentMonthKey, referenceDate]);

  function openLaunchModal(mode: LaunchMode = 'account_expense', cardId?: string) {
    setLaunchMode(mode);
    setLaunchCardId(cardId);
    setLaunchOpen(true);
  }

  function handleAlertAction(alert: SmartAlert) {
    if (alert.actionType === 'pay_transaction') {
      store.toggleTransactionPaid(alert.targetId);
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
        setInvoiceToPay(inv);
      }
    } else if (alert.actionType === 'view_account') {
      setActiveTab('accounts');
    } else if (alert.actionType === 'view_card') {
      setSelectedCardId(alert.targetId);
      setActiveTab('cards');
    }
  }

  return (
    <>
      <Layout
        activeTab={activeTab}
        monthKey={monthKey}
        isCurrentMonth={monthKey === currentMonthKey}
        referenceDateLabel={formatFullDate(referenceDate)}
        alerts={alerts}
        alertLeadDays={state.alertSettings.leadDays}
        dismissedAlertsCount={state.alertSettings.dismissedIds.length}
        onSelectTab={setActiveTab}
        onPrevMonth={() => setMonthKey((m) => addMonthsToMonthKey(m, -1))}
        onNextMonth={() => setMonthKey((m) => addMonthsToMonthKey(m, 1))}
        onCurrentMonth={() => setMonthKey(currentMonthKey)}
        onOpenNewLaunch={() =>
          openLaunchModal(activeTab === 'cards' ? 'card_purchase' : 'account_expense', selectedCardId ?? undefined)
        }
        onAlertAction={handleAlertAction}
        onDismissAlert={store.dismissAlert}
        onChangeLeadDays={store.setAlertLeadDays}
        onRestoreAlerts={store.restoreDismissedAlerts}
        onResetDemo={() => {
          store.resetDemoData();
          setMonthKey(currentMonthKey);
        }}
      >
        {activeTab === 'overview' && (
          <OverviewView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            alerts={alerts}
            onSelectMonth={setMonthKey}
            onNavigate={setActiveTab}
            onOpenLaunch={openLaunchModal}
            onPayTransaction={store.toggleTransactionPaid}
            onOpenPayInvoice={setInvoiceToPay}
            onDismissAlert={store.dismissAlert}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            onOpenLaunch={(mode) => openLaunchModal(mode)}
            onTogglePaid={store.toggleTransactionPaid}
            onDeleteTransaction={store.deleteTransaction}
            onOpenPayInvoice={setInvoiceToPay}
            onReopenInvoice={store.reopenCardInvoice}
            onGoToCard={(cardId) => {
              setSelectedCardId(cardId);
              setActiveTab('cards');
            }}
          />
        )}

        {activeTab === 'cards' && (
          <CardsView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            selectedCardId={selectedCardId}
            onSelectCard={setSelectedCardId}
            onOpenNewPurchase={(cardId) => openLaunchModal('card_purchase', cardId)}
            onOpenPayInvoice={setInvoiceToPay}
            onReopenInvoice={store.reopenCardInvoice}
            onDeletePurchase={store.deleteCardPurchase}
            onAddCard={store.addCard}
          />
        )}

        {activeTab === 'accounts' && (
          <AccountsView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            onAddAccount={store.addAccount}
            onUpdateReconciliation={store.updateAccountReconciliation}
            onAddTransfer={store.addTransaction}
            onGoToExpenses={() => setActiveTab('expenses')}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            onSelectMonth={setMonthKey}
            onAddCategory={store.addCategory}
            onUpdateCategoryBudget={store.updateCategoryBudget}
          />
        )}
      </Layout>

      <TransactionModal
        open={launchOpen}
        initialMode={launchMode}
        initialCardId={launchCardId}
        defaultDate={defaultLaunchDate}
        categories={state.categories}
        accounts={state.accounts}
        cards={state.cards}
        cardPurchases={state.cardPurchases}
        paidInvoices={state.paidInvoices}
        onClose={() => setLaunchOpen(false)}
        onAddTransaction={store.addTransaction}
        onAddCardPurchase={store.addCardPurchase}
      />

      <PayInvoiceModal
        invoice={invoiceToPay}
        state={state}
        referenceDate={referenceDate}
        onClose={() => setInvoiceToPay(null)}
        onConfirmPay={store.payCardInvoice}
      />
    </>
  );
}
