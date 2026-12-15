import { useMemo, useState } from 'react';
import { AccountsView } from './components/AccountsView';
import { CardsView } from './components/CardsView';
import { CategoriesView } from './components/CategoriesView';
import { EasyImportBanner } from './components/EasyImportBanner';
import { ExpensesView } from './components/ExpensesView';
import { HellenicBackdrop } from './components/HellenicBackdrop';
import { Layout } from './components/Layout';
import { OverviewView } from './components/OverviewView';
import { PayInvoiceModal, type PayCardTarget } from './components/PayInvoiceModal';
import { ReportsView } from './components/ReportsView';
import { SignInScreen } from './components/SignInScreen';
import { TransactionModal, type LaunchMode } from './components/TransactionModal';
import { useAppPreferences } from './hooks/useTheme';
import { useFinanceStore } from './store/useFinanceStore';
import type {
  CardInvoiceSummary,
  CardPurchase,
  CreditCard,
  NavTab,
  SmartAlert,
  Transaction,
} from './types/finance';
import { getCardInvoiceSummary, getDueDateAlerts } from './utils/finance';
import {
  addMonthsToMonthKey,
  buildClampedDate,
  formatFullDate,
  getMonthKeyFromDate,
} from './utils/format';

export default function App() {
  const store = useFinanceStore();
  const { theme, toggleTheme, hideValues, toggleHideValues } = useAppPreferences();
  const { state, referenceDate } = store;

  const currentMonthKey = getMonthKeyFromDate(referenceDate);
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);

  // Modals state
  const [launchOpen, setLaunchOpen] = useState(false);
  const [launchMode, setLaunchMode] = useState<LaunchMode>('account_expense');
  const [launchCardId, setLaunchCardId] = useState<string | undefined>(undefined);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [editingPurchase, setEditingPurchase] = useState<CardPurchase | null>(null);
  const [payCardTarget, setPayCardTarget] = useState<PayCardTarget | null>(null);

  function openPayInvoice(invoice: CardInvoiceSummary) {
    setPayCardTarget({ mode: 'invoice', invoice });
  }

  function openAmortizeCard(card: CreditCard) {
    setPayCardTarget({ mode: 'amortize', card, defaultInvoiceMonth: monthKey });
  }

  const effectiveSelectedCardId = useMemo(() => {
    if (selectedCardId && state.cards.some((c) => c.id === selectedCardId)) {
      return selectedCardId;
    }
    return state.cards[0]?.id ?? null;
  }, [selectedCardId, state.cards]);

  const alerts = useMemo(
    () => getDueDateAlerts(state, referenceDate),
    [state, referenceDate],
  );

  const defaultLaunchDate = useMemo(() => {
    if (monthKey === currentMonthKey) return referenceDate;
    return buildClampedDate(monthKey, 10);
  }, [monthKey, currentMonthKey, referenceDate]);

  function openLaunchModal(mode: LaunchMode = 'account_expense', cardId?: string) {
    setEditingTransaction(null);
    setEditingPurchase(null);
    setLaunchMode(mode);
    setLaunchCardId(cardId);
    setLaunchOpen(true);
  }

  function openEditTransaction(tx: Transaction) {
    setEditingPurchase(null);
    setEditingTransaction(tx);
    setLaunchMode(tx.kind === 'income' ? 'income' : 'account_expense');
    setLaunchOpen(true);
  }

  function openEditPurchase(purchase: CardPurchase) {
    setEditingTransaction(null);
    setEditingPurchase(purchase);
    setLaunchMode('card_purchase');
    setLaunchCardId(purchase.cardId);
    setLaunchOpen(true);
  }

  function closeLaunchModal() {
    setLaunchOpen(false);
    setEditingTransaction(null);
    setEditingPurchase(null);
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
        setPayCardTarget({ mode: 'invoice', invoice: inv });
      }
    } else if (alert.actionType === 'view_account') {
      setActiveTab('accounts');
    } else if (alert.actionType === 'view_card') {
      setSelectedCardId(alert.targetId);
      setActiveTab('cards');
    }
  }

  // Wait for Firebase Auth initialization
  if (!store.authReady) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-6">
        <HellenicBackdrop intensity="hero" />
        <div className="relative z-10 flex flex-col items-center text-center space-y-2.5">
          <img
            src="/assets/aistudio/1796257244297_2_76d87dcd.jpg"
            alt="PLOÚTOS"
            className="h-14 w-14 rounded-2xl object-cover border border-amber-500/40 shadow-lg"
          />
          <p className="font-display text-base font-bold tracking-[0.14em] text-slate-900 dark:text-amber-50">
            PLOÚTOS
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Verificando conexão com o Firebase...
          </p>
        </div>
      </div>
    );
  }

  // Require Google Sign-In or explicit local-only mode before rendering data
  if (!store.user && !store.localMode) {
    return (
      <SignInScreen
        loading={store.authLoading}
        authError={store.authError}
        authErrorCode={store.authErrorCode}
        theme={theme}
        onToggleTheme={toggleTheme}
        onSignInGoogle={store.signInWithGoogle}
        onContinueLocal={store.enterLocalMode}
      />
    );
  }

  // Loading initial cloud data after authentication
  if (store.isCloudMode && store.dataLoading) {
    return (
      <div className="relative min-h-screen flex items-center justify-center p-6">
        <HellenicBackdrop intensity="hero" />
        <div className="relative z-10 flex flex-col items-center text-center space-y-2.5">
          <img
            src="/assets/aistudio/1796257244297_2_76d87dcd.jpg"
            alt="PLOÚTOS"
            className="h-14 w-14 rounded-2xl object-cover border border-amber-500/40 shadow-lg"
          />
          <p className="font-display text-base font-bold tracking-[0.14em] text-slate-900 dark:text-amber-50">
            PLOÚTOS
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Carregando seus dados sincronizados...
          </p>
        </div>
      </div>
    );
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
        theme={theme}
        onToggleTheme={toggleTheme}
        onSelectTab={setActiveTab}
        onPrevMonth={() => setMonthKey((m) => addMonthsToMonthKey(m, -1))}
        onNextMonth={() => setMonthKey((m) => addMonthsToMonthKey(m, 1))}
        onCurrentMonth={() => setMonthKey(currentMonthKey)}
        onOpenNewLaunch={() =>
          openLaunchModal(
            activeTab === 'cards' && state.cards.length > 0 ? 'card_purchase' : 'account_expense',
            effectiveSelectedCardId ?? undefined,
          )
        }
        onAlertAction={handleAlertAction}
        onDismissAlert={store.dismissAlert}
        onChangeLeadDays={store.setAlertLeadDays}
        onRestoreAlerts={store.restoreDismissedAlerts}
        userEmail={store.user?.email}
        isCloudMode={store.isCloudMode}
        onSignInGoogle={store.signInWithGoogle}
        onSignOut={store.signOutUser}
        onClearAllData={() => {
          store.clearAllData();
          setMonthKey(currentMonthKey);
        }}
      >
        {(store.syncError || (store.localMode && store.authError)) && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
          >
            {store.syncError || store.authError}
          </div>
        )}

        <EasyImportBanner
          state={state}
          isCloudMode={store.isCloudMode}
          onImportBatch={store.importTransactionsBatch}
          onGoToExpenses={(targetMonthKey) => {
            if (targetMonthKey) setMonthKey(targetMonthKey);
            setActiveTab('expenses');
          }}
        />

        {activeTab === 'overview' && (
          <OverviewView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            alerts={alerts}
            hideValues={hideValues}
            onToggleHideValues={toggleHideValues}
            onSelectMonth={setMonthKey}
            onNavigate={setActiveTab}
            onOpenLaunch={openLaunchModal}
            onEditTransaction={openEditTransaction}
            onDeleteTransaction={store.deleteTransaction}
            onPayTransaction={store.toggleTransactionPaid}
            onOpenPayInvoice={openPayInvoice}
            onDismissAlert={store.dismissAlert}
          />
        )}

        {activeTab === 'expenses' && (
          <ExpensesView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            onOpenLaunch={(mode) => openLaunchModal(mode)}
            onEditTransaction={openEditTransaction}
            onTogglePaid={store.toggleTransactionPaid}
            onDeleteTransaction={store.deleteTransaction}
            onOpenPayInvoice={openPayInvoice}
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
            selectedCardId={effectiveSelectedCardId}
            onSelectCard={setSelectedCardId}
            onOpenNewPurchase={(cardId) => openLaunchModal('card_purchase', cardId)}
            onEditPurchase={openEditPurchase}
            onOpenPayInvoice={openPayInvoice}
            onOpenAmortizeCard={openAmortizeCard}
            onReopenInvoice={store.reopenCardInvoice}
            onReverseInvoicePayment={store.reverseInvoicePayment}
            onDeletePurchase={store.deleteCardPurchase}
            onAddCard={store.addCard}
            onUpdateCard={store.updateCard}
            onDeleteCard={store.deleteCard}
          />
        )}

        {activeTab === 'accounts' && (
          <AccountsView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            onAddAccount={store.addAccount}
            onUpdateAccount={store.updateAccount}
            onDeleteAccount={store.deleteAccount}
            onUpdateReconciliation={store.updateAccountReconciliation}
            onAddTransfer={store.addTransaction}
            onGoToExpenses={() => setActiveTab('expenses')}
          />
        )}

        {activeTab === 'categories' && (
          <CategoriesView
            state={state}
            monthKey={monthKey}
            onAddCategory={store.addCategory}
            onUpdateCategory={store.updateCategory}
            onDeleteCategory={store.deleteCategory}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'reports' && (
          <ReportsView
            state={state}
            monthKey={monthKey}
            referenceDate={referenceDate}
            onSelectMonth={setMonthKey}
            onNavigate={setActiveTab}
          />
        )}
      </Layout>

      <TransactionModal
        open={launchOpen}
        initialMode={launchMode}
        initialCardId={launchCardId}
        editingTransaction={editingTransaction}
        editingPurchase={editingPurchase}
        defaultDate={defaultLaunchDate}
        categories={state.categories}
        accounts={state.accounts}
        cards={state.cards}
        cardPurchases={state.cardPurchases}
        paidInvoices={state.paidInvoices}
        onClose={closeLaunchModal}
        onAddTransaction={store.addTransaction}
        onUpdateTransaction={store.updateTransaction}
        onDeleteTransaction={store.deleteTransaction}
        onAddCardPurchase={store.addCardPurchase}
        onUpdateCardPurchase={store.updateCardPurchase}
        onDeleteCardPurchase={store.deleteCardPurchase}
        onAddCategory={store.addCategory}
      />

      <PayInvoiceModal
        target={payCardTarget}
        state={state}
        referenceDate={referenceDate}
        onClose={() => setPayCardTarget(null)}
        onConfirmAmortize={store.amortizeCard}
      />
    </>
  );
}
