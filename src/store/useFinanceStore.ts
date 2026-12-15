import { useCallback, useEffect, useState } from 'react';
import {
  browserPopupRedirectResolver,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  IS_SAME_ORIGIN_AUTH_DOMAIN,
  isSessionStorageAvailable,
  OperationType,
} from '../firebase';
import type {
  AppState,
  BankAccount,
  CardPurchase,
  Category,
  CreditCard,
  PaidInvoice,
  RecurrenceMode,
  Transaction,
  TransactionKind,
} from '../types/finance';
import {
  createDefaultCategories,
  createDefaultZeroedAccount,
  createZeroedState,
} from '../data/seedData';
import {
  computeInvoiceMonth,
  createCardPurchaseSeries,
  createTransactionSeries,
  getCardInvoiceSummary,
  INVOICE_CATEGORY_ID,
  planCardAmortization,
} from '../utils/finance';
import { formatBRL, formatMonthShort, getTodayISO, roundCents } from '../utils/format';

const LOCAL_STORAGE_KEY = 'clarafluxo_state_v2';
const LOCAL_MODE_KEY = 'clarafluxo_local_mode';

function sanitizeString(value: string, maxLen: number, fallback = ''): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function sanitizeColor(value: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test(value) ? value : '#0F766E';
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function loadLocalState(): AppState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createZeroedState();
    const parsed = JSON.parse(raw) as AppState;
    if (
      !parsed ||
      !Array.isArray(parsed.accounts) ||
      !Array.isArray(parsed.cards) ||
      !Array.isArray(parsed.transactions) ||
      !Array.isArray(parsed.cardPurchases)
    ) {
      return createZeroedState();
    }
    return parsed;
  } catch {
    return createZeroedState();
  }
}

function getInitialLocalMode(): boolean {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('local') === '1' || params.get('autostart') === '1') {
      return true;
    }
    return window.localStorage.getItem(LOCAL_MODE_KEY) === 'true';
  } catch {
    return false;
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

export interface UpdateTransactionPayload {
  description: string;
  amount: number;
  date: string;
  categoryId: string;
  accountId: string;
  paid: boolean;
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

export interface UpdateCardPurchasePayload {
  description: string;
  amount: number;
  purchaseDate: string;
  categoryId: string;
  notes?: string;
}

export interface UpdateAccountPayload {
  name: string;
  institution: string;
  initialBalance: number;
  color?: string;
}

export interface UpdateCardPayload {
  name: string;
  brand: string;
  limit: number;
  closingDay: number;
  dueDay: number;
  defaultAccountId: string;
  color?: string;
}

export interface UpdateCategoryPayload {
  name: string;
  color: string;
  budget?: number;
}

export function useFinanceStore() {
  const referenceDate = getTodayISO();

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [localMode, setLocalMode] = useState<boolean>(() => getInitialLocalMode());
  const [dataLoading, setDataLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [state, setState] = useState<AppState>(() => loadLocalState());

  const isCloudMode = Boolean(user && !localMode);

  // Persist local mode state
  useEffect(() => {
    if (!localMode) return;
    try {
      window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota
    }
  }, [state, localMode]);

  // Listen to Firebase Auth state and complete any pending same-origin redirect login
  useEffect(() => {
    if (IS_SAME_ORIGIN_AUTH_DOMAIN) {
      void getRedirectResult(auth, browserPopupRedirectResolver).catch((error) => {
        const code = (error as { code?: string })?.code ?? '';
        if (code && code !== 'auth/no-auth-event') {
          setAuthErrorCode(code);
          if (code === 'auth/unauthorized-domain') {
            const host = typeof window !== 'undefined' ? window.location.hostname : '';
            setAuthError(
              `O domínio "${host || 'atual'}" ainda não está autorizado no Firebase Auth. Adicione-o em Authentication → Settings → Authorized domains.`,
            );
          } else {
            setAuthError('Não foi possível concluir o login com o Google. Tente novamente.');
          }
        }
      });
    }

    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setLocalMode(false);
        try {
          window.localStorage.removeItem(LOCAL_MODE_KEY);
        } catch {
          // ignore
        }
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Initialize workspace + attach real-time Firestore listeners ONLY when authenticated
  useEffect(() => {
    if (!authReady || !user || localMode) {
      setDataLoading(false);
      return;
    }

    let cancelled = false;
    const uid = user.uid;
    const unsubs: Array<() => void> = [];

    async function bootstrapAndSubscribe() {
      setDataLoading(true);
      setSyncError(null);

      const userDocPath = `users/${uid}`;
      const userDocRef = doc(db, 'users', uid);

      try {
        const snap = await getDoc(userDocRef);
        if (!snap.exists()) {
          const batch = writeBatch(db);
          batch.set(userDocRef, {
            ownerId: uid,
            alertLeadDays: 5,
            dismissedAlertIds: [],
            initialized: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          for (const cat of createDefaultCategories()) {
            batch.set(doc(db, 'users', uid, 'categories', cat.id), {
              ownerId: uid,
              name: cat.name,
              color: cat.color,
              budget: 0,
              kind: cat.kind,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const acc = createDefaultZeroedAccount();
          batch.set(doc(db, 'users', uid, 'accounts', acc.id), {
            ownerId: uid,
            name: acc.name,
            institution: acc.institution,
            initialBalance: 0,
            color: acc.color,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await batch.commit();
        }
      } catch (error) {
        if (!cancelled) {
          handleFirestoreError(error, OperationType.WRITE, userDocPath);
        }
        return;
      }

      if (cancelled) return;

      // Subscribe to user workspace settings
      unsubs.push(
        onSnapshot(
          userDocRef,
          (docSnap) => {
            if (!docSnap.exists()) return;
            const d = docSnap.data();
            setState((prev) => ({
              ...prev,
              alertSettings: {
                leadDays: typeof d.alertLeadDays === 'number' ? d.alertLeadDays : 5,
                dismissedIds: Array.isArray(d.dismissedAlertIds) ? d.dismissedAlertIds : [],
              },
            }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, userDocPath);
          },
        ),
      );

      // Categories
      const catPath = `users/${uid}/categories`;
      unsubs.push(
        onSnapshot(
          query(collection(db, catPath), where('ownerId', '==', uid)),
          (snap) => {
            const categories: Category[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? ''),
                color: String(data.color ?? '#0F766E'),
                budget: Number(data.budget ?? 0),
                kind: data.kind === 'income' ? 'income' : 'expense',
              };
            });
            setState((prev) => ({ ...prev, categories }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, catPath);
          },
        ),
      );

      // Accounts
      const accPath = `users/${uid}/accounts`;
      unsubs.push(
        onSnapshot(
          query(collection(db, accPath), where('ownerId', '==', uid)),
          (snap) => {
            const accounts: BankAccount[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? ''),
                institution: String(data.institution ?? 'Banco'),
                initialBalance: Number(data.initialBalance ?? 0),
                color: String(data.color ?? '#0F766E'),
                lastReconciledStatement:
                  typeof data.lastReconciledStatement === 'number'
                    ? data.lastReconciledStatement
                    : undefined,
                lastReconciledAt:
                  typeof data.lastReconciledAt === 'string' ? data.lastReconciledAt : undefined,
              };
            });
            setState((prev) => ({ ...prev, accounts }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, accPath);
          },
        ),
      );

      // Cards
      const cardPath = `users/${uid}/cards`;
      unsubs.push(
        onSnapshot(
          query(collection(db, cardPath), where('ownerId', '==', uid)),
          (snap) => {
            const cards: CreditCard[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name ?? ''),
                brand: String(data.brand ?? 'Mastercard'),
                limit: Number(data.limit ?? 0),
                closingDay: Number(data.closingDay ?? 25),
                dueDay: Number(data.dueDay ?? 5),
                defaultAccountId: String(data.defaultAccountId ?? ''),
                color: String(data.color ?? '#0F766E'),
              };
            });
            setState((prev) => ({ ...prev, cards }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, cardPath);
          },
        ),
      );

      // Transactions
      const txPath = `users/${uid}/transactions`;
      unsubs.push(
        onSnapshot(
          query(collection(db, txPath), where('ownerId', '==', uid)),
          (snap) => {
            const transactions: Transaction[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                kind: data.kind as TransactionKind,
                description: String(data.description ?? ''),
                amount: Number(data.amount ?? 0),
                date: String(data.date ?? ''),
                categoryId: String(data.categoryId ?? 'cat-outros'),
                accountId: String(data.accountId ?? ''),
                destinationAccountId:
                  typeof data.destinationAccountId === 'string'
                    ? data.destinationAccountId
                    : undefined,
                paid: Boolean(data.paid),
                paidAt: typeof data.paidAt === 'string' ? data.paidAt : undefined,
                recurrenceMode: (data.recurrenceMode as RecurrenceMode) ?? 'single',
                seriesId: typeof data.seriesId === 'string' ? data.seriesId : undefined,
                installmentNumber:
                  typeof data.installmentNumber === 'number' ? data.installmentNumber : undefined,
                installmentTotal:
                  typeof data.installmentTotal === 'number' ? data.installmentTotal : undefined,
                linkedCardId:
                  typeof data.linkedCardId === 'string' ? data.linkedCardId : undefined,
                linkedInvoiceMonth:
                  typeof data.linkedInvoiceMonth === 'string'
                    ? data.linkedInvoiceMonth
                    : undefined,
                notes: typeof data.notes === 'string' ? data.notes : undefined,
              };
            });
            setState((prev) => ({ ...prev, transactions }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, txPath);
          },
        ),
      );

      // Card Purchases
      const cpPath = `users/${uid}/cardPurchases`;
      unsubs.push(
        onSnapshot(
          query(collection(db, cpPath), where('ownerId', '==', uid)),
          (snap) => {
            const cardPurchases: CardPurchase[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                cardId: String(data.cardId ?? ''),
                description: String(data.description ?? ''),
                amount: Number(data.amount ?? 0),
                totalPurchaseAmount: Number(data.totalPurchaseAmount ?? data.amount ?? 0),
                purchaseDate: String(data.purchaseDate ?? ''),
                invoiceMonth: String(data.invoiceMonth ?? ''),
                categoryId: String(data.categoryId ?? 'cat-outros'),
                recurrenceMode: (data.recurrenceMode as RecurrenceMode) ?? 'single',
                seriesId: typeof data.seriesId === 'string' ? data.seriesId : undefined,
                installmentNumber:
                  typeof data.installmentNumber === 'number' ? data.installmentNumber : undefined,
                installmentTotal:
                  typeof data.installmentTotal === 'number' ? data.installmentTotal : undefined,
                notes: typeof data.notes === 'string' ? data.notes : undefined,
              };
            });
            setState((prev) => ({ ...prev, cardPurchases }));
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, cpPath);
          },
        ),
      );

      // Paid Invoices
      const piPath = `users/${uid}/paidInvoices`;
      unsubs.push(
        onSnapshot(
          query(collection(db, piPath), where('ownerId', '==', uid)),
          (snap) => {
            const paidInvoices: PaidInvoice[] = snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                cardId: String(data.cardId ?? ''),
                invoiceMonth: String(data.invoiceMonth ?? ''),
                amount: Number(data.amount ?? 0),
                paidAt: String(data.paidAt ?? ''),
                accountId: String(data.accountId ?? ''),
                transactionId: String(data.transactionId ?? ''),
              };
            });
            setState((prev) => ({ ...prev, paidInvoices }));
            setDataLoading(false);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, piPath);
          },
        ),
      );
    }

    void bootstrapAndSubscribe().catch((err) => {
      if (!cancelled) {
        setSyncError(err instanceof Error ? err.message : String(err));
        setDataLoading(false);
      }
    });

    return () => {
      cancelled = true;
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, user, localMode]);

  const signInWithGoogle = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);

    if (!isSessionStorageAvailable()) {
      setAuthErrorCode('auth/web-storage-unsupported');
      setAuthError(
        'O navegador bloqueou o sessionStorage necessário para o login com Google (comum no Safari do iPhone em Navegação Privada ou com bloqueio de cookies).',
      );
      setAuthLoading(false);
      return;
    }

    try {
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
      setLocalMode(false);
      try {
        window.localStorage.removeItem(LOCAL_MODE_KEY);
      } catch {
        // ignore
      }
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      const rawMessage = error instanceof Error ? error.message : String(error ?? '');

      // On same-origin Vercel deployments (with /__/auth/* proxy), automatically fall back
      // to signInWithRedirect if iOS Safari blocks popups.
      if (
        IS_SAME_ORIGIN_AUTH_DOMAIN &&
        (code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
          return;
        } catch (redirectError) {
          const rCode = (redirectError as { code?: string })?.code ?? '';
          setAuthErrorCode(rCode || 'auth/web-storage-unsupported');
          setAuthError('Não foi possível abrir o login do Google neste navegador. Tente abrir no Safari.');
          return;
        }
      }

      const isStorageIssue =
        code === 'auth/web-storage-unsupported' ||
        code === 'auth/missing-initial-state' ||
        /sessionStorage|initial state/i.test(rawMessage);

      setAuthErrorCode(isStorageIssue ? 'auth/web-storage-unsupported' : code || null);

      if (isStorageIssue) {
        setAuthError(
          'O navegador bloqueou o sessionStorage durante o login com Google (comum no iPhone/Safari em Navegação Privada ou com "Bloquear todos os cookies" ativo).',
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Login cancelado. Clique novamente para entrar com sua conta Google.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site ou abra o app diretamente no Safari/Chrome e tente novamente.',
        );
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `O domínio "${host || 'atual'}" ainda não está autorizado no Firebase Auth. Adicione-o em Authentication → Settings → Authorized domains.`,
        );
      } else if (code === 'auth/operation-not-supported-in-this-environment') {
        setAuthError(
          'Este navegador interno não suporta login com Google. Toque no menu e escolha "Abrir no Safari" ou "Abrir no navegador".',
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Sem conexão com o Firebase. Verifique sua internet e tente novamente.');
      } else {
        setAuthError('Não foi possível conectar com o Google agora. Tente novamente.');
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await signOut(auth);
    setLocalMode(false);
    setState(createZeroedState());
  }, []);

  const enterLocalMode = useCallback(() => {
    setLocalMode(true);
    setState(loadLocalState());
    try {
      window.localStorage.setItem(LOCAL_MODE_KEY, 'true');
    } catch {
      // ignore
    }
  }, []);

  // --- CRUD Mutations (Cloud Firestore + Local fallback) ---

  const addTransaction = useCallback(
    async (payload: AddTransactionPayload) => {
      const idPrefix = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entries = createTransactionSeries({
        idPrefix,
        ...payload,
        description: sanitizeString(payload.description, 140, 'Lançamento'),
        notes: payload.notes ? sanitizeString(payload.notes, 300) : undefined,
      });

      if (!isCloudMode || !user) {
        setState((prev) => ({ ...prev, transactions: [...prev.transactions, ...entries] }));
        return entries;
      }

      const uid = user.uid;
      const path = `users/${uid}/transactions`;
      try {
        // Chunk writes into batches of 8 to stay safely within Firestore's 20 rule-lookup limit per batch
        for (let i = 0; i < entries.length; i += 8) {
          const chunk = entries.slice(i, i + 8);
          const batch = writeBatch(db);
          for (const entry of chunk) {
            const docData = stripUndefined({
              ownerId: uid,
              kind: entry.kind,
              description: entry.description,
              amount: entry.amount,
              date: entry.date,
              categoryId: entry.categoryId,
              accountId: entry.accountId,
              destinationAccountId: entry.destinationAccountId,
              paid: entry.paid,
              paidAt: entry.paidAt,
              recurrenceMode: entry.recurrenceMode,
              seriesId: entry.seriesId,
              installmentNumber: entry.installmentNumber,
              installmentTotal: entry.installmentTotal,
              notes: entry.notes,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, path, entry.id), docData);
          }
          await batch.commit();
        }
        setSyncError(null);
      } catch (error) {
        setSyncError('Não foi possível salvar o lançamento no servidor. Tente novamente.');
        handleFirestoreError(error, OperationType.CREATE, path);
      }
      return entries;
    },
    [isCloudMode, user],
  );

  const importTransactionsBatch = useCallback(
    async (entries: Transaction[]): Promise<number> => {
      const existingIds = new Set(state.transactions.map((t) => t.id));
      const sanitized: Transaction[] = [];

      for (const entry of entries) {
        if (!entry.id || existingIds.has(entry.id)) continue;
        existingIds.add(entry.id);
        sanitized.push({
          ...entry,
          description: sanitizeString(entry.description, 140, 'Lançamento'),
          amount: roundCents(Math.max(0.01, entry.amount)),
          paidAt: entry.paid ? entry.paidAt || entry.date : undefined,
          notes: entry.notes ? sanitizeString(entry.notes, 300) : undefined,
        });
      }

      if (sanitized.length === 0) return 0;

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          transactions: [...prev.transactions, ...sanitized],
        }));
        return sanitized.length;
      }

      const uid = user.uid;
      const path = `users/${uid}/transactions`;
      try {
        // Chunk writes into batches of 8 to stay safely within Firestore's 20 rule-lookup limit per batch
        for (let i = 0; i < sanitized.length; i += 8) {
          const chunk = sanitized.slice(i, i + 8);
          const batch = writeBatch(db);
          for (const entry of chunk) {
            const docData = stripUndefined({
              ownerId: uid,
              kind: entry.kind,
              description: entry.description,
              amount: entry.amount,
              date: entry.date,
              categoryId: entry.categoryId,
              accountId: entry.accountId,
              destinationAccountId: entry.destinationAccountId,
              paid: entry.paid,
              paidAt: entry.paid ? entry.paidAt || entry.date : undefined,
              recurrenceMode: entry.recurrenceMode,
              seriesId: entry.seriesId,
              installmentNumber: entry.installmentNumber,
              installmentTotal: entry.installmentTotal,
              notes: entry.notes,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, path, entry.id), docData);
          }
          await batch.commit();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
        throw error;
      }

      return sanitized.length;
    },
    [isCloudMode, user, state.transactions],
  );

  const updateTransaction = useCallback(
    async (transactionId: string, payload: UpdateTransactionPayload) => {
      const cleanDesc = sanitizeString(payload.description, 140, 'Lançamento');
      const cleanAmount = roundCents(Math.max(0.01, payload.amount));
      const cleanNotes = payload.notes ? sanitizeString(payload.notes, 300) : undefined;

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((tx) => {
            if (tx.id !== transactionId) return tx;
            return {
              ...tx,
              description: cleanDesc,
              amount: cleanAmount,
              date: payload.date,
              categoryId: payload.categoryId,
              accountId: payload.accountId,
              paid: payload.paid,
              paidAt: payload.paid ? tx.paidAt || payload.date : undefined,
              notes: cleanNotes,
            };
          }),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/transactions/${transactionId}`;
      const existing = state.transactions.find((t) => t.id === transactionId);
      try {
        await updateDoc(doc(db, 'users', uid, 'transactions', transactionId), {
          description: cleanDesc,
          amount: cleanAmount,
          date: payload.date,
          categoryId: payload.categoryId,
          accountId: payload.accountId,
          paid: payload.paid,
          paidAt: payload.paid ? existing?.paidAt || payload.date : deleteField(),
          notes: cleanNotes ?? deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.transactions],
  );

  const toggleTransactionPaid = useCallback(
    async (transactionId: string) => {
      const existing = state.transactions.find((t) => t.id === transactionId);
      if (!existing) return;
      const nextPaid = !existing.paid;

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          transactions: prev.transactions.map((tx) =>
            tx.id === transactionId
              ? { ...tx, paid: nextPaid, paidAt: nextPaid ? referenceDate : undefined }
              : tx,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/transactions/${transactionId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'transactions', transactionId), {
          paid: nextPaid,
          paidAt: nextPaid ? referenceDate : deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.transactions, referenceDate],
  );

  const deleteTransaction = useCallback(
    async (transactionId: string, deleteSeries = false) => {
      const target = state.transactions.find((t) => t.id === transactionId);
      if (!target) return;

      if (!isCloudMode || !user) {
        setState((prev) => {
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
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/transactions/${transactionId}`;
      try {
        const batch = writeBatch(db);
        const toRemove =
          deleteSeries && target.seriesId
            ? state.transactions.filter((t) => t.seriesId === target.seriesId)
            : [target];

        for (const tx of toRemove) {
          batch.delete(doc(db, 'users', uid, 'transactions', tx.id));
        }
        if (target.kind === 'invoice_payment') {
          const linkedRecords = state.paidInvoices.filter(
            (p) => p.transactionId === transactionId,
          );
          for (const linked of linkedRecords) {
            batch.delete(doc(db, 'users', uid, 'paidInvoices', linked.id));
          }
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.transactions, state.paidInvoices],
  );

  const addCardPurchase = useCallback(
    async (payload: AddCardPurchasePayload) => {
      const card = state.cards.find((c) => c.id === payload.cardId);
      if (!card) return;
      const idPrefix = `cp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const entries = createCardPurchaseSeries({
        idPrefix,
        card,
        description: sanitizeString(payload.description, 140, 'Compra'),
        amount: payload.amount,
        purchaseDate: payload.purchaseDate,
        categoryId: payload.categoryId,
        recurrenceMode: payload.recurrenceMode,
        installments: payload.installments,
        amountIsTotal: payload.amountIsTotal,
        notes: payload.notes ? sanitizeString(payload.notes, 300) : undefined,
      });

      if (!isCloudMode || !user) {
        setState((prev) => ({ ...prev, cardPurchases: [...prev.cardPurchases, ...entries] }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/cardPurchases`;
      try {
        // Chunk writes into batches of 8 so 10x/12x/24x installments never hit Firestore's 20 rule-lookup batch limit
        for (let i = 0; i < entries.length; i += 8) {
          const chunk = entries.slice(i, i + 8);
          const batch = writeBatch(db);
          for (const entry of chunk) {
            const docData = stripUndefined({
              ownerId: uid,
              cardId: entry.cardId,
              description: entry.description,
              amount: entry.amount,
              totalPurchaseAmount: entry.totalPurchaseAmount,
              purchaseDate: entry.purchaseDate,
              invoiceMonth: entry.invoiceMonth,
              categoryId: entry.categoryId,
              recurrenceMode: entry.recurrenceMode,
              seriesId: entry.seriesId,
              installmentNumber: entry.installmentNumber,
              installmentTotal: entry.installmentTotal,
              notes: entry.notes,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            batch.set(doc(db, path, entry.id), docData);
          }
          await batch.commit();
        }
        setSyncError(null);
      } catch (error) {
        setSyncError('Não foi possível salvar a compra no cartão. Tente novamente.');
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [isCloudMode, user, state.cards],
  );

  const updateCardPurchase = useCallback(
    async (purchaseId: string, payload: UpdateCardPurchasePayload) => {
      const existing = state.cardPurchases.find((p) => p.id === purchaseId);
      if (!existing) return;
      const card = state.cards.find((c) => c.id === existing.cardId);
      const cleanDesc = sanitizeString(payload.description, 140, 'Compra');
      const cleanAmount = roundCents(Math.max(0.01, payload.amount));
      const cleanNotes = payload.notes ? sanitizeString(payload.notes, 300) : undefined;
      const nextInvoiceMonth =
        card && payload.purchaseDate !== existing.purchaseDate && !existing.installmentTotal
          ? computeInvoiceMonth(payload.purchaseDate, card)
          : existing.invoiceMonth;
      const nextTotal = existing.installmentTotal ? existing.totalPurchaseAmount : cleanAmount;

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          cardPurchases: prev.cardPurchases.map((p) =>
            p.id === purchaseId
              ? {
                  ...p,
                  description: cleanDesc,
                  amount: cleanAmount,
                  totalPurchaseAmount: nextTotal,
                  purchaseDate: payload.purchaseDate,
                  invoiceMonth: nextInvoiceMonth,
                  categoryId: payload.categoryId,
                  notes: cleanNotes,
                }
              : p,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/cardPurchases/${purchaseId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'cardPurchases', purchaseId), {
          description: cleanDesc,
          amount: cleanAmount,
          totalPurchaseAmount: nextTotal,
          purchaseDate: payload.purchaseDate,
          invoiceMonth: nextInvoiceMonth,
          categoryId: payload.categoryId,
          notes: cleanNotes ?? deleteField(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.cardPurchases, state.cards],
  );

  const deleteCardPurchase = useCallback(
    async (purchaseId: string, deleteSeries = false) => {
      const target = state.cardPurchases.find((p) => p.id === purchaseId);
      if (!target) return;

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          cardPurchases:
            deleteSeries && target.seriesId
              ? prev.cardPurchases.filter((p) => p.seriesId !== target.seriesId)
              : prev.cardPurchases.filter((p) => p.id !== purchaseId),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/cardPurchases/${purchaseId}`;
      try {
        const batch = writeBatch(db);
        const toRemove =
          deleteSeries && target.seriesId
            ? state.cardPurchases.filter((p) => p.seriesId === target.seriesId)
            : [target];
        for (const item of toRemove) {
          batch.delete(doc(db, 'users', uid, 'cardPurchases', item.id));
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.cardPurchases],
  );

  const amortizeCard = useCallback(
    async (
      cardId: string,
      amount: number,
      accountId: string,
      paidAt: string,
      targetInvoiceMonth?: string,
    ) => {
      const card = state.cards.find((c) => c.id === cardId);
      if (!card) {
        throw new Error('Cartão não encontrado.');
      }

      const resolvedAccount =
        state.accounts.find((a) => a.id === accountId) ?? state.accounts[0];
      if (!resolvedAccount) {
        throw new Error('Cadastre ao menos uma conta corrente antes de pagar o cartão.');
      }
      const resolvedAccountId = resolvedAccount.id;
      const safePaidAt = /^\d{4}-\d{2}-\d{2}$/.test(paidAt) ? paidAt : referenceDate;

      const cleanAmount = roundCents(amount);
      if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) {
        throw new Error('Informe um valor maior que R$ 0,00 para o pagamento.');
      }

      const steps = planCardAmortization(
        card,
        cleanAmount,
        safePaidAt,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
        targetInvoiceMonth,
      );
      if (steps.length === 0) {
        throw new Error('Não foi possível aplicar este pagamento ao cartão.');
      }

      const firstStep = steps[0];
      const firstSummary = getCardInvoiceSummary(
        card,
        firstStep.invoiceMonth,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
      );

      let rawDescription = `Fatura ${card.name}`;
      if (steps.length > 1) {
        rawDescription = `Amortização ${card.name}`;
      } else if (firstStep.isPrepaidCredit) {
        rawDescription = `Crédito antecipado ${card.name}`;
      } else if (firstStep.newRemaining > 0) {
        rawDescription = `Pag. parcial ${card.name}`;
      } else if (firstSummary.paidAmount > 0) {
        rawDescription = `Fatura ${card.name} (Restante)`;
      }
      const description = sanitizeString(rawDescription, 140, 'Pagamento de Cartão');

      const rawNotes =
        steps.length > 1
          ? `Amortizado em ${steps
              .map((s) => `${formatMonthShort(s.invoiceMonth)} (${formatBRL(s.appliedAmount)})`)
              .join(', ')}`
          : firstStep.isPrepaidCredit
            ? `Crédito antecipado para ${formatMonthShort(firstStep.invoiceMonth)}`
            : undefined;
      const notes = rawNotes ? sanitizeString(rawNotes, 300) : undefined;

      const stamp = Date.now();
      const txId = `tx_inv_${cardId}_${firstStep.invoiceMonth.replace('-', '_')}_${stamp}`;
      const paidRecords: PaidInvoice[] = steps.map((step, idx) => ({
        id: `pi_${cardId}_${step.invoiceMonth.replace('-', '_')}_${stamp}_${idx}`,
        cardId,
        invoiceMonth: step.invoiceMonth,
        amount: step.appliedAmount,
        paidAt: safePaidAt,
        accountId: resolvedAccountId,
        transactionId: txId,
      }));

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          transactions: [
            ...prev.transactions,
            {
              id: txId,
              kind: 'invoice_payment',
              description,
              amount: cleanAmount,
              date: safePaidAt,
              categoryId: INVOICE_CATEGORY_ID,
              accountId: resolvedAccountId,
              paid: true,
              paidAt: safePaidAt,
              recurrenceMode: 'single',
              linkedCardId: cardId,
              linkedInvoiceMonth: firstStep.invoiceMonth,
              notes,
            },
          ],
          paidInvoices: [...prev.paidInvoices, ...paidRecords],
        }));
        return;
      }

      const uid = user.uid;
      const txPath = `users/${uid}/transactions/${txId}`;
      const txRef = doc(db, 'users', uid, 'transactions', txId);

      // Step 1: Persist the checking-account debit transaction first so it exists in Firestore
      // before paidInvoices validates exists(.../transactions/{txId}).
      try {
        await setDoc(
          txRef,
          stripUndefined({
            ownerId: uid,
            kind: 'invoice_payment',
            description,
            amount: cleanAmount,
            date: safePaidAt,
            categoryId: INVOICE_CATEGORY_ID,
            accountId: resolvedAccountId,
            paid: true,
            paidAt: safePaidAt,
            recurrenceMode: 'single',
            linkedCardId: cardId,
            linkedInvoiceMonth: firstStep.invoiceMonth,
            notes,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        );
      } catch (error) {
        setSyncError(
          'Não foi possível debitar o pagamento na conta corrente. Verifique sua conta selecionada e tente novamente.',
        );
        handleFirestoreError(error, OperationType.CREATE, txPath);
      }

      // Step 2: Persist each allocated paidInvoice record referencing the committed transaction.
      const createdPaidRefs: Array<ReturnType<typeof doc>> = [];
      try {
        for (const rec of paidRecords) {
          const paidRef = doc(db, 'users', uid, 'paidInvoices', rec.id);
          const paidPayload = {
            ownerId: uid,
            cardId: rec.cardId,
            invoiceMonth: rec.invoiceMonth,
            amount: rec.amount,
            paidAt: rec.paidAt,
            accountId: rec.accountId,
            transactionId: rec.transactionId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          try {
            await setDoc(paidRef, paidPayload);
          } catch {
            await new Promise((resolve) => setTimeout(resolve, 350));
            await setDoc(paidRef, paidPayload);
          }
          createdPaidRefs.push(paidRef);
        }
        setSyncError(null);
      } catch (error) {
        // Roll back created paidInvoice records and Step 1 transaction so no orphans remain.
        for (const ref of createdPaidRefs) {
          await deleteDoc(ref).catch(() => {});
        }
        await deleteDoc(txRef).catch(() => {});
        setSyncError(
          'Não foi possível confirmar a amortização no cartão no servidor. Tente novamente.',
        );
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `users/${uid}/paidInvoices/${paidRecords[0].id}`,
        );
      }
    },
    [
      isCloudMode,
      user,
      state.cards,
      state.accounts,
      state.cardPurchases,
      state.paidInvoices,
      referenceDate,
    ],
  );

  const payCardInvoice = useCallback(
    async (
      cardId: string,
      invoiceMonth: string,
      accountId: string,
      paidAt: string,
      customAmount?: number,
    ) => {
      const card = state.cards.find((c) => c.id === cardId);
      if (!card) {
        throw new Error('Cartão não encontrado.');
      }
      const summary = getCardInvoiceSummary(
        card,
        invoiceMonth,
        state.cardPurchases,
        state.paidInvoices,
        referenceDate,
      );
      const amountToPay = customAmount !== undefined ? roundCents(customAmount) : roundCents(summary.total);
      if (!Number.isFinite(amountToPay) || amountToPay <= 0) {
        throw new Error('Informe um valor maior que R$ 0,00 para o pagamento.');
      }
      await amortizeCard(cardId, amountToPay, accountId, paidAt, invoiceMonth);
    },
    [amortizeCard, state.cards, state.cardPurchases, state.paidInvoices, referenceDate],
  );

  const reopenCardInvoice = useCallback(
    async (cardId: string, invoiceMonth: string) => {
      const directRecords = state.paidInvoices.filter(
        (p) => p.cardId === cardId && p.invoiceMonth === invoiceMonth,
      );
      if (directRecords.length === 0) return;

      const txIds = new Set(directRecords.map((r) => r.transactionId).filter(Boolean));
      const allLinkedRecords = state.paidInvoices.filter(
        (p) =>
          (p.cardId === cardId && p.invoiceMonth === invoiceMonth) ||
          (p.transactionId && txIds.has(p.transactionId)),
      );
      const recordIds = new Set(allLinkedRecords.map((r) => r.id));

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          paidInvoices: prev.paidInvoices.filter((p) => !recordIds.has(p.id)),
          transactions: prev.transactions.filter((t) => !txIds.has(t.id)),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/paidInvoices/${allLinkedRecords[0].id}`;
      try {
        for (const record of allLinkedRecords) {
          await deleteDoc(doc(db, 'users', uid, 'paidInvoices', record.id));
        }
        for (const txId of txIds) {
          await deleteDoc(doc(db, 'users', uid, 'transactions', txId)).catch(() => {});
        }
        setSyncError(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.paidInvoices],
  );

  const reverseInvoicePayment = useCallback(
    async (paidInvoiceId: string) => {
      const record = state.paidInvoices.find((p) => p.id === paidInvoiceId);
      if (!record) return;

      const linkedRecords = record.transactionId
        ? state.paidInvoices.filter((p) => p.transactionId === record.transactionId)
        : [record];
      const linkedIds = new Set(linkedRecords.map((r) => r.id));

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          paidInvoices: prev.paidInvoices.filter((p) => !linkedIds.has(p.id)),
          transactions: record.transactionId
            ? prev.transactions.filter((t) => t.id !== record.transactionId)
            : prev.transactions,
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/paidInvoices/${record.id}`;
      try {
        for (const rec of linkedRecords) {
          await deleteDoc(doc(db, 'users', uid, 'paidInvoices', rec.id));
        }
        if (record.transactionId) {
          await deleteDoc(doc(db, 'users', uid, 'transactions', record.transactionId)).catch(
            () => {},
          );
        }
        setSyncError(null);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.paidInvoices],
  );

  const addAccount = useCallback(
    async (account: Omit<BankAccount, 'id'>) => {
      const id = `acc_${Date.now()}`;
      const clean: BankAccount = {
        id,
        name: sanitizeString(account.name, 80, 'Conta'),
        institution: sanitizeString(account.institution, 80, 'Banco'),
        initialBalance: roundCents(account.initialBalance),
        color: sanitizeColor(account.color),
      };

      if (!isCloudMode || !user) {
        setState((prev) => ({ ...prev, accounts: [...prev.accounts, clean] }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/accounts/${id}`;
      try {
        await setDoc(doc(db, 'users', uid, 'accounts', id), {
          ownerId: uid,
          name: clean.name,
          institution: clean.institution,
          initialBalance: clean.initialBalance,
          color: clean.color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [isCloudMode, user],
  );

  const updateAccount = useCallback(
    async (accountId: string, payload: UpdateAccountPayload) => {
      const cleanName = sanitizeString(payload.name, 80, 'Conta');
      const cleanInstitution = sanitizeString(payload.institution, 80, 'Banco');
      const cleanBalance = roundCents(payload.initialBalance);
      const existing = state.accounts.find((a) => a.id === accountId);
      const cleanColor = sanitizeColor(payload.color ?? existing?.color ?? '#0F766E');

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((acc) =>
            acc.id === accountId
              ? {
                  ...acc,
                  name: cleanName,
                  institution: cleanInstitution,
                  initialBalance: cleanBalance,
                  color: cleanColor,
                }
              : acc,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/accounts/${accountId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'accounts', accountId), {
          name: cleanName,
          institution: cleanInstitution,
          initialBalance: cleanBalance,
          color: cleanColor,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.accounts],
  );

  const deleteAccount = useCallback(
    async (accountId: string) => {
      const fallbackAccountId = state.accounts.find((a) => a.id !== accountId)?.id ?? '';

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== accountId),
          cards: prev.cards.map((c) =>
            c.defaultAccountId === accountId ? { ...c, defaultAccountId: fallbackAccountId } : c,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/accounts/${accountId}`;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'accounts', accountId));
        for (const card of state.cards.filter((c) => c.defaultAccountId === accountId)) {
          batch.update(doc(db, 'users', uid, 'cards', card.id), {
            defaultAccountId: fallbackAccountId,
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.accounts, state.cards],
  );

  const updateAccountReconciliation = useCallback(
    async (accountId: string, statementBalance: number) => {
      const cleanBalance = roundCents(statementBalance);
      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          accounts: prev.accounts.map((acc) =>
            acc.id === accountId
              ? {
                  ...acc,
                  lastReconciledStatement: cleanBalance,
                  lastReconciledAt: referenceDate,
                }
              : acc,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/accounts/${accountId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'accounts', accountId), {
          lastReconciledStatement: cleanBalance,
          lastReconciledAt: referenceDate,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, referenceDate],
  );

  const addCard = useCallback(
    async (card: Omit<CreditCard, 'id'>) => {
      const id = `card_${Date.now()}`;
      const clean: CreditCard = {
        id,
        name: sanitizeString(card.name, 80, 'Cartão'),
        brand: sanitizeString(card.brand, 40, 'Mastercard'),
        limit: roundCents(Math.max(0, card.limit)),
        closingDay: Math.max(1, Math.min(28, Math.floor(card.closingDay))),
        dueDay: Math.max(1, Math.min(28, Math.floor(card.dueDay))),
        defaultAccountId: card.defaultAccountId || '',
        color: sanitizeColor(card.color),
      };

      if (!isCloudMode || !user) {
        setState((prev) => ({ ...prev, cards: [...prev.cards, clean] }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/cards/${id}`;
      try {
        await setDoc(doc(db, 'users', uid, 'cards', id), {
          ownerId: uid,
          name: clean.name,
          brand: clean.brand,
          limit: clean.limit,
          closingDay: clean.closingDay,
          dueDay: clean.dueDay,
          defaultAccountId: clean.defaultAccountId,
          color: clean.color,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
    },
    [isCloudMode, user],
  );

  const updateCard = useCallback(
    async (cardId: string, payload: UpdateCardPayload) => {
      const existing = state.cards.find((c) => c.id === cardId);
      const cleanName = sanitizeString(payload.name, 80, 'Cartão');
      const cleanBrand = sanitizeString(payload.brand, 40, 'Mastercard');
      const cleanLimit = roundCents(Math.max(0, payload.limit));
      const cleanClosing = Math.max(1, Math.min(28, Math.floor(payload.closingDay)));
      const cleanDue = Math.max(1, Math.min(28, Math.floor(payload.dueDay)));
      const cleanColor = sanitizeColor(payload.color ?? existing?.color ?? '#0F766E');

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          cards: prev.cards.map((c) =>
            c.id === cardId
              ? {
                  ...c,
                  name: cleanName,
                  brand: cleanBrand,
                  limit: cleanLimit,
                  closingDay: cleanClosing,
                  dueDay: cleanDue,
                  defaultAccountId: payload.defaultAccountId,
                  color: cleanColor,
                }
              : c,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/cards/${cardId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'cards', cardId), {
          name: cleanName,
          brand: cleanBrand,
          limit: cleanLimit,
          closingDay: cleanClosing,
          dueDay: cleanDue,
          defaultAccountId: payload.defaultAccountId,
          color: cleanColor,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.cards],
  );

  const deleteCard = useCallback(
    async (cardId: string) => {
      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          cards: prev.cards.filter((c) => c.id !== cardId),
          cardPurchases: prev.cardPurchases.filter((p) => p.cardId !== cardId),
          paidInvoices: prev.paidInvoices.filter((p) => p.cardId !== cardId),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/cards/${cardId}`;
      try {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'cards', cardId));
        for (const p of state.cardPurchases.filter((cp) => cp.cardId === cardId)) {
          batch.delete(doc(db, 'users', uid, 'cardPurchases', p.id));
        }
        for (const pi of state.paidInvoices.filter((inv) => inv.cardId === cardId)) {
          batch.delete(doc(db, 'users', uid, 'paidInvoices', pi.id));
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.cardPurchases, state.paidInvoices],
  );

  const addCategory = useCallback(
    async (category: Omit<Category, 'id'>): Promise<Category> => {
      const id = `cat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
      const clean: Category = {
        id,
        name: sanitizeString(category.name, 60, 'Categoria'),
        color: sanitizeColor(category.color),
        budget: roundCents(Math.max(0, category.budget)),
        kind: category.kind,
      };

      if (!isCloudMode || !user) {
        setState((prev) => ({ ...prev, categories: [...prev.categories, clean] }));
        return clean;
      }

      const uid = user.uid;
      const path = `users/${uid}/categories/${id}`;
      try {
        await setDoc(doc(db, 'users', uid, 'categories', id), {
          ownerId: uid,
          name: clean.name,
          color: clean.color,
          budget: clean.budget,
          kind: clean.kind,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, path);
      }
      return clean;
    },
    [isCloudMode, user],
  );

  const updateCategory = useCallback(
    async (categoryId: string, payload: UpdateCategoryPayload) => {
      const existing = state.categories.find((c) => c.id === categoryId);
      const cleanName = sanitizeString(payload.name, 60, existing?.name || 'Categoria');
      const cleanColor = sanitizeColor(payload.color);
      const cleanBudget = roundCents(Math.max(0, payload.budget ?? existing?.budget ?? 0));

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          categories: prev.categories.map((c) =>
            c.id === categoryId
              ? { ...c, name: cleanName, color: cleanColor, budget: cleanBudget }
              : c,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/categories/${categoryId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'categories', categoryId), {
          name: cleanName,
          color: cleanColor,
          budget: cleanBudget,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.categories],
  );

  const deleteCategory = useCallback(
    async (categoryId: string, reassignToCategoryId?: string) => {
      if (categoryId === INVOICE_CATEGORY_ID) return;
      const nextTargetId =
        reassignToCategoryId && reassignToCategoryId !== categoryId
          ? reassignToCategoryId
          : undefined;

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== categoryId),
          transactions: nextTargetId
            ? prev.transactions.map((t) =>
                t.categoryId === categoryId ? { ...t, categoryId: nextTargetId } : t,
              )
            : prev.transactions,
          cardPurchases: nextTargetId
            ? prev.cardPurchases.map((p) =>
                p.categoryId === categoryId ? { ...p, categoryId: nextTargetId } : p,
              )
            : prev.cardPurchases,
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/categories/${categoryId}`;
      try {
        const affectedTx = nextTargetId
          ? state.transactions.filter((t) => t.categoryId === categoryId)
          : [];
        const affectedPurchases = nextTargetId
          ? state.cardPurchases.filter((p) => p.categoryId === categoryId)
          : [];

        const batch = writeBatch(db);
        batch.delete(doc(db, 'users', uid, 'categories', categoryId));

        if (nextTargetId) {
          for (const tx of affectedTx) {
            batch.update(doc(db, 'users', uid, 'transactions', tx.id), {
              categoryId: nextTargetId,
              updatedAt: serverTimestamp(),
            });
          }
          for (const purchase of affectedPurchases) {
            batch.update(doc(db, 'users', uid, 'cardPurchases', purchase.id), {
              categoryId: nextTargetId,
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, path);
      }
    },
    [isCloudMode, user, state.transactions, state.cardPurchases],
  );

  const updateCategoryBudget = useCallback(
    async (categoryId: string, budget: number) => {
      const cleanBudget = roundCents(Math.max(0, budget));
      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          categories: prev.categories.map((c) =>
            c.id === categoryId ? { ...c, budget: cleanBudget } : c,
          ),
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}/categories/${categoryId}`;
      try {
        await updateDoc(doc(db, 'users', uid, 'categories', categoryId), {
          budget: cleanBudget,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user],
  );

  const setAlertLeadDays = useCallback(
    async (leadDays: number) => {
      const cleanDays = Math.max(1, Math.min(30, Math.floor(leadDays)));
      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          alertSettings: { ...prev.alertSettings, leadDays: cleanDays },
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          alertLeadDays: cleanDays,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user],
  );

  const dismissAlert = useCallback(
    async (alertId: string) => {
      const nextIds = state.alertSettings.dismissedIds.includes(alertId)
        ? state.alertSettings.dismissedIds
        : [...state.alertSettings.dismissedIds, alertId].slice(-50);

      if (!isCloudMode || !user) {
        setState((prev) => ({
          ...prev,
          alertSettings: { ...prev.alertSettings, dismissedIds: nextIds },
        }));
        return;
      }

      const uid = user.uid;
      const path = `users/${uid}`;
      try {
        await updateDoc(doc(db, 'users', uid), {
          dismissedAlertIds: nextIds,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, path);
      }
    },
    [isCloudMode, user, state.alertSettings.dismissedIds],
  );

  const restoreDismissedAlerts = useCallback(async () => {
    if (!isCloudMode || !user) {
      setState((prev) => ({
        ...prev,
        alertSettings: { ...prev.alertSettings, dismissedIds: [] },
      }));
      return;
    }

    const uid = user.uid;
    const path = `users/${uid}`;
    try {
      await updateDoc(doc(db, 'users', uid), {
        dismissedAlertIds: [],
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }, [isCloudMode, user]);

  const clearAllData = useCallback(async () => {
    if (!isCloudMode || !user) {
      const zeroed = createZeroedState();
      setState(zeroed);
      try {
        window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(zeroed));
      } catch {
        // ignore
      }
      return;
    }

    const uid = user.uid;
    const subcols = ['transactions', 'cardPurchases', 'paidInvoices', 'cards', 'accounts', 'categories'] as const;

    try {
      for (const sub of subcols) {
        const subPath = `users/${uid}/${sub}`;
        const snap = await getDocs(query(collection(db, subPath), where('ownerId', '==', uid)));
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += 400) {
          const batch = writeBatch(db);
          for (const d of docs.slice(i, i + 400)) {
            batch.delete(d.ref);
          }
          await batch.commit();
        }
      }

      // Recreate clean zeroed account + zero-budget default categories + reset dismissed alerts
      const initBatch = writeBatch(db);
      initBatch.update(doc(db, 'users', uid), {
        initialized: true,
        dismissedAlertIds: [],
        updatedAt: serverTimestamp(),
      });

      for (const cat of createDefaultCategories()) {
        initBatch.set(doc(db, 'users', uid, 'categories', cat.id), {
          ownerId: uid,
          name: cat.name,
          color: cat.color,
          budget: 0,
          kind: cat.kind,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const acc = createDefaultZeroedAccount();
      initBatch.set(doc(db, 'users', uid, 'accounts', acc.id), {
        ownerId: uid,
        name: acc.name,
        institution: acc.institution,
        initialBalance: 0,
        color: acc.color,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await initBatch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }, [isCloudMode, user]);

  return {
    state,
    referenceDate,
    user,
    authReady,
    authLoading,
    authError,
    authErrorCode,
    localMode,
    isCloudMode,
    dataLoading,
    syncError,
    signInWithGoogle,
    signOutUser,
    enterLocalMode,
    addTransaction,
    importTransactionsBatch,
    updateTransaction,
    toggleTransactionPaid,
    deleteTransaction,
    addCardPurchase,
    updateCardPurchase,
    deleteCardPurchase,
    amortizeCard,
    payCardInvoice,
    reopenCardInvoice,
    reverseInvoicePayment,
    addAccount,
    updateAccount,
    deleteAccount,
    updateAccountReconciliation,
    addCard,
    updateCard,
    deleteCard,
    addCategory,
    updateCategory,
    deleteCategory,
    updateCategoryBudget,
    setAlertLeadDays,
    dismissAlert,
    restoreDismissedAlerts,
    clearAllData,
  };
}
