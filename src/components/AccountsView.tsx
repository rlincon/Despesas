import { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AppState, BankAccount } from '../types/finance';
import type { AddTransactionPayload, UpdateAccountPayload } from '../store/useFinanceStore';
import { getAccountBalances } from '../utils/finance';
import { formatBRL, formatFullDate, formatMonthLong } from '../utils/format';

interface AccountsViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  onAddAccount: (account: Omit<BankAccount, 'id'>) => void;
  onUpdateAccount: (accountId: string, payload: UpdateAccountPayload) => void;
  onDeleteAccount: (accountId: string) => void;
  onUpdateReconciliation: (accountId: string, statementBalance: number) => void;
  onAddTransfer: (payload: AddTransactionPayload) => void;
  onGoToExpenses: () => void;
}

function getInstitutionMonogram(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return (words[0] ?? 'BK').slice(0, 2).toUpperCase();
}

export function AccountsView({
  state,
  monthKey,
  referenceDate,
  onAddAccount,
  onUpdateAccount,
  onDeleteAccount,
  onUpdateReconciliation,
  onAddTransfer,
  onGoToExpenses,
}: AccountsViewProps) {
  const [statementInputs, setStatementInputs] = useState<Record<string, string>>({});
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);
  const [confirmDeleteAcc, setConfirmDeleteAcc] = useState<BankAccount | null>(null);

  // Add / Edit account form
  const [accName, setAccName] = useState('');
  const [accBank, setAccBank] = useState('');
  const [accInitial, setAccInitial] = useState('0');
  const [accError, setAccError] = useState('');

  // Transfer form
  const [fromAccId, setFromAccId] = useState(state.accounts[0]?.id ?? '');
  const [toAccId, setToAccId] = useState(state.accounts[1]?.id ?? state.accounts[0]?.id ?? '');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(referenceDate);
  const [transferError, setTransferError] = useState('');

  const snapshots = state.accounts.map((account) => ({
    account,
    balances: getAccountBalances(account, state, monthKey, referenceDate),
  }));

  const totalRealized = snapshots.reduce((sum, s) => sum + s.balances.realizedBalance, 0);
  const totalProjected = snapshots.reduce((sum, s) => sum + s.balances.projectedBalance, 0);

  function openCreateAccount() {
    setEditingAccount(null);
    setAccName('');
    setAccBank('');
    setAccInitial('0');
    setAccError('');
    setShowAddAccount(true);
  }

  function openEditAccount(account: BankAccount) {
    setEditingAccount(account);
    setAccName(account.name);
    setAccBank(account.institution);
    setAccInitial(String(account.initialBalance).replace('.', ','));
    setAccError('');
    setShowAddAccount(true);
  }

  function handleSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = accInitial.trim() === '' ? '0' : accInitial.replace(/\./g, '').replace(',', '.');
    const parsedInitial = Number(cleaned);
    if (!accName.trim()) {
      setAccError('Informe o nome da conta.');
      return;
    }
    if (!Number.isFinite(parsedInitial)) {
      setAccError('Informe um saldo inicial válido (ex.: 0 ou 1500,00).');
      return;
    }

    if (editingAccount) {
      onUpdateAccount(editingAccount.id, {
        name: accName.trim(),
        institution: accBank.trim() || 'Banco',
        initialBalance: parsedInitial,
        color: editingAccount.color,
      });
    } else {
      onAddAccount({
        name: accName.trim(),
        institution: accBank.trim() || 'Banco',
        initialBalance: parsedInitial,
        color: '#10B981',
      });
    }

    setShowAddAccount(false);
    setEditingAccount(null);
  }

  function handleTransferSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = Number(transferAmount.replace(/\./g, '').replace(',', '.'));
    if (!fromAccId || !toAccId || fromAccId === toAccId) {
      setTransferError('Escolha duas contas diferentes para transferir.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setTransferError('Informe um valor válido maior que zero.');
      return;
    }
    const fromName = state.accounts.find((a) => a.id === fromAccId)?.name ?? 'Conta origem';
    const toName = state.accounts.find((a) => a.id === toAccId)?.name ?? 'Conta destino';
    onAddTransfer({
      kind: 'transfer',
      description: `Transferência: ${fromName} → ${toName}`,
      amount: parsed,
      date: transferDate,
      categoryId: 'cat-outros',
      accountId: fromAccId,
      destinationAccountId: toAccId,
      paid: true,
      recurrenceMode: 'single',
      repeatCount: 1,
      amountIsTotal: false,
    });
    setTransferAmount('');
    setTransferError('');
    setShowTransfer(false);
  }

  return (
    <div className="space-y-6">
      {/* Summary & Primary Actions */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 fintech-hero-surface px-6 py-5">
        <div className="flex flex-wrap items-center gap-8">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Saldo total conciliado</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
              {formatBRL(totalRealized)}
            </p>
          </div>
          <div className="border-l border-slate-200 dark:border-slate-800 pl-8">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Saldo previsto ({formatMonthLong(monthKey)})
            </p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                totalProjected < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatBRL(totalProjected)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {state.accounts.length >= 2 && (
            <button
              type="button"
              onClick={() => {
                setFromAccId(state.accounts[0]?.id ?? '');
                setToAccId(state.accounts[1]?.id ?? '');
                setTransferError('');
                setShowTransfer(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              Transferir entre Contas
            </button>
          )}
          <button
            type="button"
            onClick={openCreateAccount}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nova Conta
          </button>
        </div>
      </section>

      {/* Account List with Editable Initial Balance & Bank Statement Reconciliation */}
      {snapshots.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Nenhuma conta corrente cadastrada
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cadastre sua primeira conta com saldo inicial R$ 0,00 ou com o valor atual do seu banco.
          </p>
          <button
            type="button"
            onClick={openCreateAccount}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Cadastrar Primeira Conta
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {snapshots.map(({ account, balances }) => {
            const inputVal =
              statementInputs[account.id] ??
              (account.lastReconciledStatement !== undefined
                ? String(account.lastReconciledStatement).replace('.', ',')
                : '');
            const parsedStatement = Number(inputVal.replace(/\./g, '').replace(',', '.'));
            const hasValidStatement = inputVal.trim() !== '' && Number.isFinite(parsedStatement);
            const diff = hasValidStatement
              ? Math.round((parsedStatement - balances.realizedBalance) * 100) / 100
              : null;

            return (
              <section
                key={account.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/12 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300 shrink-0"
                        aria-hidden="true"
                      >
                        {getInstitutionMonogram(account.institution || account.name)}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                          {account.name}
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {account.institution} · Saldo inicial:{' '}
                          <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                            {formatBRL(account.initialBalance)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAccount(account)}
                        aria-label={`Editar conta e saldo inicial de ${account.name}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                        Alterar saldo
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteAcc(account)}
                        aria-label={`Excluir conta ${account.name}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-100 dark:border-slate-800/80 py-4">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Saldo atual (conciliado)</p>
                      <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {formatBRL(balances.realizedBalance)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Saldo previsto fim do mês</p>
                      <p
                        className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                          balances.projectedBalance < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatBRL(balances.projectedBalance)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <div>
                      <span>A receber: </span>
                      <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{formatBRL(balances.pendingIncomes)}
                      </strong>
                      <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                      <span>A pagar: </span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        -{formatBRL(balances.pendingOutflows)}
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={onGoToExpenses}
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap"
                    >
                      Ver extrato
                    </button>
                  </div>
                </div>

                {/* Bank Statement Reconciliation Check */}
                <div className="mt-5 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <label
                    htmlFor={`reconcile-${account.id}`}
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Conferência com o saldo real do banco (conciliação bancária)
                  </label>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      id={`reconcile-${account.id}`}
                      type="text"
                      inputMode="decimal"
                      value={inputVal}
                      onChange={(e) =>
                        setStatementInputs((prev) => ({ ...prev, [account.id]: e.target.value }))
                      }
                      placeholder="Saldo no app do banco"
                      className="flex-1 min-w-[150px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!hasValidStatement}
                      onClick={() => {
                        if (hasValidStatement) onUpdateReconciliation(account.id, parsedStatement);
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                    >
                      Registrar conferência
                    </button>
                  </div>

                  {diff !== null && (
                    <p
                      className={`mt-2 flex items-center gap-1.5 text-xs ${
                        Math.abs(diff) < 0.01
                          ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {Math.abs(diff) < 0.01 ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Saldo 100% conciliado com o extrato bancário (diferença R$ 0,00).</span>
                        </>
                      ) : (
                        <span>
                          Diferença de{' '}
                          <strong className="font-mono tabular-nums">
                            {formatBRL(diff, { signed: true })}
                          </strong>{' '}
                          em relação ao saldo conciliado — verifique lançamentos pendentes.
                        </span>
                      )}
                    </p>
                  )}

                  {account.lastReconciledAt && (
                    <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                      Última conferência registrada em {formatFullDate(account.lastReconciledAt)}
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Add / Edit Account Modal */}
      {showAddAccount && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-account-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddAccount(false);
          }}
        >
          <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
              <h3 id="add-account-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingAccount ? 'Editar Conta Corrente' : 'Nova Conta Corrente'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAccount(false)}
                aria-label="Fechar modal de conta corrente"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveAccount} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
              <div>
                <label htmlFor="acc-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nome da conta
                </label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ex.: Conta Salário Bradesco"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="acc-bank" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Instituição financeira
                </label>
                <input
                  id="acc-bank"
                  type="text"
                  value={accBank}
                  onChange={(e) => setAccBank(e.target.value)}
                  placeholder="Ex.: Bradesco, Inter, Nubank, Itaú"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="acc-initial" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Saldo inicial (R$)
                  </label>
                  <button
                    type="button"
                    onClick={() => setAccInitial('0')}
                    className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                  >
                    Zerar (R$ 0,00)
                  </button>
                </div>
                <input
                  id="acc-initial"
                  type="text"
                  inputMode="decimal"
                  required
                  value={accInitial}
                  onChange={(e) => setAccInitial(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Informe 0 para começar zerado ou o saldo real disponível hoje na sua conta.
                </p>
              </div>
              {accError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                  {accError}
                </p>
              )}
              </div>
              <div className="shrink-0 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setShowAddAccount(false)}
                  className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  {editingAccount ? 'Salvar Alterações' : 'Criar Conta'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation */}
      {confirmDeleteAcc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3 id="delete-account-title" className="text-base font-semibold text-slate-900 dark:text-white">
              Excluir conta corrente
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
              Tem certeza que deseja excluir <strong className="text-slate-900 dark:text-slate-200">{confirmDeleteAcc.name}</strong>? Se quiser apenas zerar o valor, use o botão <strong className="text-slate-900 dark:text-slate-200">Alterar saldo</strong>.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteAcc(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteAccount(confirmDeleteAcc.id);
                  setConfirmDeleteAcc(null);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white"
              >
                Excluir conta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {showTransfer && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTransfer(false);
          }}
        >
          <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
              <h3 id="transfer-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Transferência entre Contas
              </h3>
              <button
                type="button"
                onClick={() => setShowTransfer(false)}
                aria-label="Fechar transferência"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>
            <form onSubmit={handleTransferSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
              <div>
                <label htmlFor="tr-from" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Conta de origem
                </label>
                <select
                  id="tr-from"
                  value={fromAccId}
                  onChange={(e) => setFromAccId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tr-to" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Conta de destino
                </label>
                <select
                  id="tr-to"
                  value={toAccId}
                  onChange={(e) => setToAccId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="tr-val" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    id="tr-val"
                    type="text"
                    inputMode="decimal"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="tr-date" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Data
                  </label>
                  <input
                    id="tr-date"
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              {transferError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                  {transferError}
                </p>
              )}
              </div>
              <div className="shrink-0 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setShowTransfer(false)}
                  className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  Confirmar Transferência
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
