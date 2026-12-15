export type TransactionKind = 'expense' | 'income' | 'transfer' | 'invoice_payment';

export type RecurrenceMode = 'single' | 'installment' | 'fixed';

export type NavTab = 'overview' | 'expenses' | 'cards' | 'accounts' | 'categories' | 'reports';

export interface Category {
  id: string;
  name: string;
  color: string;
  budget: number; // monthly spending target in BRL (0 = no target)
  kind: 'expense' | 'income';
}

export interface BankAccount {
  id: string;
  name: string;
  institution: string;
  initialBalance: number;
  color: string;
  lastReconciledStatement?: number;
  lastReconciledAt?: string; // YYYY-MM-DD
}

export interface CreditCard {
  id: string;
  name: string;
  brand: string;
  limit: number;
  closingDay: number; // 1..28
  dueDay: number; // 1..28
  defaultAccountId: string;
  color: string;
}

export interface Transaction {
  id: string;
  kind: TransactionKind;
  description: string;
  amount: number; // always positive
  date: string; // YYYY-MM-DD (due date or execution date)
  categoryId: string;
  accountId: string;
  destinationAccountId?: string; // for transfers
  paid: boolean; // reconciled / settled in checking account
  paidAt?: string; // YYYY-MM-DD
  recurrenceMode: RecurrenceMode;
  seriesId?: string;
  installmentNumber?: number;
  installmentTotal?: number;
  linkedCardId?: string; // set when kind === 'invoice_payment'
  linkedInvoiceMonth?: string; // YYYY-MM when kind === 'invoice_payment'
  notes?: string;
}

export interface CardPurchase {
  id: string;
  cardId: string;
  description: string;
  amount: number; // installment value for this billing cycle
  totalPurchaseAmount: number;
  purchaseDate: string; // YYYY-MM-DD
  invoiceMonth: string; // YYYY-MM
  categoryId: string;
  recurrenceMode: RecurrenceMode;
  seriesId?: string;
  installmentNumber?: number;
  installmentTotal?: number;
  notes?: string;
}

export interface PaidInvoice {
  id: string;
  cardId: string;
  invoiceMonth: string; // YYYY-MM
  amount: number;
  paidAt: string; // YYYY-MM-DD
  accountId: string;
  transactionId: string;
}

export interface AlertSettings {
  leadDays: number; // notify bills due within N days
  dismissedIds: string[];
}

export interface AppState {
  categories: Category[];
  accounts: BankAccount[];
  cards: CreditCard[];
  transactions: Transaction[];
  cardPurchases: CardPurchase[];
  paidInvoices: PaidInvoice[];
  alertSettings: AlertSettings;
}

export type InvoiceStatus = 'empty' | 'open' | 'closed' | 'overdue' | 'paid';

export interface CardInvoiceSummary {
  cardId: string;
  cardName: string;
  invoiceMonth: string;
  closingDate: string;
  dueDate: string;
  total: number; // remaining unpaid amount due on this invoice (0 when fully paid)
  itemsTotal: number; // gross sum of card purchases in this billing cycle
  paidAmount: number; // total amount already settled for this billing cycle
  prepaidCredit: number; // amount paid in excess of current itemsTotal (credit for upcoming purchases)
  items: CardPurchase[];
  status: InvoiceStatus;
  paidRecord?: PaidInvoice;
  paidRecords: PaidInvoice[]; // all partial/full payments made toward this invoice (newest first)
  defaultAccountId: string;
}

export interface CardAmortizationStep {
  invoiceMonth: string;
  previousRemaining: number;
  appliedAmount: number;
  newRemaining: number;
  isPrepaidCredit: boolean;
}

export interface CardMetrics {
  cardId: string;
  limit: number;
  usedLimit: number;
  prepaidCredit: number;
  availableLimit: number;
  utilizationPercent: number;
}

export interface AccountBalances {
  accountId: string;
  realizedBalance: number;
  projectedBalance: number;
  pendingIncomes: number;
  pendingOutflows: number;
  monthIncomes: number;
  monthOutflows: number;
}

export interface MonthLedgerRow {
  id: string;
  source: 'transaction' | 'card_invoice';
  kind: TransactionKind;
  description: string;
  amount: number;
  date: string;
  categoryId: string;
  accountId: string;
  paid: boolean;
  paidAt?: string;
  recurrenceMode?: RecurrenceMode;
  seriesId?: string;
  installmentNumber?: number;
  installmentTotal?: number;
  cardId?: string;
  invoiceMonth?: string;
  invoiceItemCount?: number;
  invoiceItemsTotal?: number;
  invoicePaidAmount?: number;
  invoiceStatus?: InvoiceStatus;
  transactionRef?: Transaction;
}

export type AlertSeverity = 'overdue' | 'today' | 'soon' | 'warning';

export interface SmartAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  amount?: number;
  dueDate?: string;
  daysDelta?: number; // negative = overdue, 0 = today, positive = days left
  actionType: 'pay_transaction' | 'pay_invoice' | 'view_account' | 'view_card';
  targetId: string;
  invoiceMonth?: string;
  accountId?: string;
}

export interface MonthlyCashFlowPoint {
  monthKey: string;
  label: string;
  incomes: number;
  directExpenses: number;
  cardInvoices: number;
  totalOutflows: number;
  net: number;
  isProjected: boolean;
}

export interface DailyBalancePoint {
  day: number;
  date: string;
  balance: number;
  inflows: number;
  outflows: number;
}

export interface CategoryBreakdownItem {
  categoryId: string;
  name: string;
  color: string;
  amount: number;
  budget: number;
  sharePercent: number;
  budgetPercent: number;
  count: number;
}

export interface FutureCommitmentPoint {
  monthKey: string;
  label: string;
  installments: number;
  fixedBills: number;
  cardInstallments: number;
  total: number;
}
