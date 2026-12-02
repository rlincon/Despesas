import { useCallback, useEffect, useState } from 'react';
import type {
  AppState,
  BankAccount,
  Category,
  CreditCard,
  RecurrenceMode,
  TransactionKind,
} from '../types/finance';
import { createSeedState, DEFAULT_REFERENCE_DATE } from '../data/seedData';
import {
  createCardPurchaseSeries,
  createTransactionSeries,
  getCardInvoiceSummary,
  INVOICE_CATEGORY_ID,
} from '../utils/finance';
import { roundCents } from '../utils/format';

const STORAGE_KEY = 'clarafluxo_state_v1';

function loadInitialState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed = JSON.parse(raw) as AppState;
    if (
      !parsed ||
      !Array.isArray(parsed.accounts) ||
      !Array.isArray(parsed.cards) ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.cardPurchases)
    ) {
      return createSeedState();
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

export interface AddTransactionPayload {
  kind: Exclude<TransactionKind, 'invoice_payment'>;
  description: string;
  amount: number;
  date: string;
  categoryId: string;
  accountId: string;
  destinationAccountId?: string;
  paid: boolean;
  recurrenceMode: RecurrenceMode;
  repeatCount: number;
  amountIsTotal: boolean;
  notes?: string;
}

export interface AddCardPurchasePayload {
  cardId: string;
  description: string;
  amount: number;
  purchaseDate: string;
  categoryId: string;
  recurrenceMode: RecurrenceMode;
  installments: number;
  amountIsTotal: boolean;
  notes?: string;
}

export function useFinanceStore() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const referenceDate = DEFAULT_REFERENCE_DATE;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  const addTransaction = useCallback((payload: AddTransactionPayload) => {
    const idPrefix = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const entries = createTransactionSeries({
      idPrefix,
      ...payload,
    });
    setState((prev) => ({
      ...prev,
      transactions: [...prev.transactions, ...entries],
    }));
    return entries;
  }, []);

  const addCardPurchase = useCallback((payload: AddCardPurchasePayload) => {
    setState((prev) => {
      const card = prev.cards.find((c) => c.id === payload.cardId);
      if (!card) return prev;
      const idPrefix = `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entries = createCardPurchaseSeries({
        idPrefix,
        card,
        description: payload.description,
        amount: payload.amount,
        purchaseDate: payload.purchaseDate,
        categoryId: payload.categoryId,
        recurrenceMode: payload.recurrenceMode,
        installments: payload.installments,
        amountIsTotal: payload.amountIsTotal,
        notes: payload.notes,
      });
      return {
        ...prev,
        cardPurchases: [...prev.cardPurchases, ...entries],
      };
    });
  }, []);

  const toggleTransactionPaid = useCallback((transactionId: string) => {
    setState((prev) => ({
      ...prev,
      transactions: prev.transactions.map((tx) => {
        if (tx.id !== transactionId) return tx;
        const nextPaid = !tx.paid;
        return {
          ...tx,
          paid: nextPaid,
          paidAt: nextPaid ? referenceDate : undefined,
        };
      }),
    }));
  }, [referenceDate]);

  const deleteTransaction = useCallback((transactionId: string, deleteSeries = false) => {
    setState((prev) => {
      const target = prev.transactions.find((t) => t.id === transactionId);
      if (!target) return prev;

      // If deleting a paid invoice transaction, also reopen the linked invoice
      const nextPaidInvoices =
        target.kind === 'invoice_payment'
          ? prev.paidInvoices.filter((p) => p.transactionId !== transactionId)
          : prev.paidInvoices;

      const nextTransactions =
        deleteSeries && target.seriesId
          ? prev.transactions.filter((t) => t.seriesId !== target.seriesId)
          : prev.transactions.filter((t) => t.id !== transactionId);

      return {
        ...prev,
        transactions: nextTransactions,
        paidInvoices: nextPaidInvoices,
      };
    });
  }, []);

  const deleteCardPurchase = useCallback((purchaseId: string, deleteSeries = false) => {
    setState((prev) => {
      const target = prev.cardPurchases.find((p) => p.id === purchaseId);
      if (!target) return prev;
      const nextPurchases =
        deleteSeries && target.seriesId
          ? prev.cardPurchases.filter((p) => p.seriesId !== target.seriesId)
          : prev.cardPurchases.filter((p) => p.id !== purchaseId);
      return {
        ...prev,
        cardPurchases: nextPurchases,
      };
    });
  }, []);

  const payCardInvoice = useCallback(
    (cardId: string, invoiceMonth: string, accountId: string, paidAt: string) => {
      setState((prev) => {
        const card = prev.cards.find((c) => c.id === cardId);
        if (!card) return prev;
        const alreadyPaid = prev.paidInvoices.some(
          (p) => p.cardId === cardId && p.invoiceMonth === invoiceMonth,
        );
        if (alreadyPaid) return prev;

        const summary = getCardInvoiceSummary(
          card,
          invoiceMonth,
          prev.cardPurchases,
          prev.paidInvoices,
          referenceDate,
        );
        if (summary.total <= 0) return prev;

        const txId = `tx-inv-${cardId}-${invoiceMonth}-${Date.now()}`;
        const paidRecordId = `pi-${cardId}-${invoiceMonth}-${Date.now()}`;

        const invoiceTx = {
          id: txId,
          kind: 'invoice_payment' as const,
          description: `Fatura ${card.name}`,
          amount: summary.total,
          date: summary.dueDate,
          categoryId: INVOICE_CATEGORY_ID,
          accountId,
          paid: true,
          paidAt,
          recurrenceMode: 'single' as const,
          linkedCardId: cardId,
          linkedInvoiceMonth: invoiceMonth,
        };

        return {
          ...prev,
          transactions: [...prev.transactions, invoiceTx],
          paidInvoices: [
            ...prev.paidInvoices,
            {
              id: paidRecordId,
              cardId,
              invoiceMonth,
              amount: summary.total,
              paidAt,
              accountId,
              transactionId: txId,
            },
          ],
        };
      });
    },
    [referenceDate],
  );

  const reopenCardInvoice = useCallback((cardId: string, invoiceMonth: string) => {
    setState((prev) => {
      const record = prev.paidInvoices.find(
        (p) => p.cardId === cardId && p.invoiceMonth === invoiceMonth,
      );
      if (!record) return prev;
      return {
        ...prev,
        paidInvoices: prev.paidInvoices.filter((p) => p.id !== record.id),
        transactions: prev.transactions.filter((t) => t.id !== record.transactionId),
      };
    });
  }, []);

  const addAccount = useCallback((account: Omit<BankAccount, 'id'>) => {
    const newAccount: BankAccount = {
      ...account,
      id: `acc-${Date.now()}`,
      initialBalance: roundCents(account.initialBalance),
    };
    setState((prev) => ({
      ...prev,
      accounts: [...prev.accounts, newAccount],
    }));
  }, []);

  const updateAccountReconciliation = useCallback(
    (accountId: string, statementBalance: number) => {
      setState((prev) => ({
        ...prev,
        accounts: prev.accounts.map((acc) =>
          acc.id === accountId
            ? {
                ...acc,
                lastReconciledStatement: roundCents(statementBalance),
                lastReconciledAt: referenceDate,
              }
            : acc,
        ),
      }));
    },
    [referenceDate],
  );

  const addCard = useCallback((card: Omit<CreditCard, 'id'>) => {
    const newCard: CreditCard = {
      ...card,
      id: `card-${Date.now()}`,
      limit: roundCents(card.limit),
    };
    setState((prev) => ({
      ...prev,
      cards: [...prev.cards, newCard],
    }));
  }, []);

  const addCategory = useCallback((category: Omit<Category, 'id'>) => {
    const newCat: Category = {
      ...category,
      id: `cat-${Date.now()}`,
      budget: roundCents(category.budget),
    };
    setState((prev) => ({
      ...prev,
      categories: [...prev.categories, newCat],
    }));
  }, []);

  const updateCategoryBudget = useCallback((categoryId: string, budget: number) => {
    setState((prev) => ({
      ...prev,
      categories: prev.categories.map((c) =>
        c.id === categoryId ? { ...c, budget: Math.max(0, roundCents(budget)) } : c,
      ),
    }));
  }, []);

  const setAlertLeadDays = useCallback((leadDays: number) => {
    setState((prev) => ({
      ...prev,
      alertSettings: {
        ...prev.alertSettings,
        leadDays: Math.max(1, Math.min(30, Math.floor(leadDays))),
      },
    }));
  }, []);

  const dismissAlert = useCallback((alertId: string) => {
    setState((prev) => ({
      ...prev,
      alertSettings: {
        ...prev.alertSettings,
        dismissedIds: prev.alertSettings.dismissedIds.includes(alertId)
          ? prev.alertSettings.dismissedIds
          : [...prev.alertSettings.dismissedIds, alertId],
      },
    }));
  }, []);

  const restoreDismissedAlerts = useCallback(() => {
    setState((prev) => ({
      ...prev,
      alertSettings: {
        ...prev.alertSettings,
        dismissedIds: [],
      },
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
  }, []);

  return {
    state,
    referenceDate,
    addTransaction,
    addCardPurchase,
    toggleTransactionPaid,
    deleteTransaction,
    deleteCardPurchase,
    payCardInvoice,
    reopenCardInvoice,
    addAccount,
    updateAccountReconciliation,
    addCard,
    addCategory,
    updateCategoryBudget,
    setAlertLeadDays,
    dismissAlert,
    restoreDismissedAlerts,
    resetDemoData,
  };
}
