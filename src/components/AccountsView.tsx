import { useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Landmark, Plus, X } from 'lucide-react';
import type { AppState, BankAccount } from '../types/finance';
import type { AddTransactionPayload } from '../store/useFinanceStore';
import { getAccountBalances } from '../utils/finance';
import { formatBRL, formatFullDate, formatMonthLong } from '../utils/format';

interface AccountsViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  onAddAccount: (account: Omit<BankAccount, 'id'>) => void;
  onUpdateReconciliation: (accountId: string, statementBalance: number) => void;
  onAddTransfer: (payload: AddTransactionPayload) => void;
  onGoToExpenses: () => void;
}

export function AccountsView({
  state,
  monthKey,
  referenceDate,
  onAddAccount,
  onUpdateReconciliation,
  onAddTransfer,
  onGoToExpenses,
}: AccountsViewProps) {
  const [statementInputs, setStatementInputs] = useState<Record<string, string>>({});
  const [showAddAccount, setShowAddAccount] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);

  // Add account form
  const [accName, setAccName] = useState('');
  const [accBank, setAccBank] = useState('');
  const [accInitial, setAccInitial] = useState('0');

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

  function handleAddAccount(e: React.FormEvent) {
    e.preventDefault();
    const parsedInitial = Number(accInitial.replace(/\./g, '').replace(',', '.'));
    if (!accName.trim() || !Number.isFinite(parsedInitial)) return;
    onAddAccount({
      name: accName.trim(),
      institution: accBank.trim() || 'Banco',
      initialBalance: parsedInitial,
      color: '#0F766E',
    });
    setAccName('');
    setAccBank('');
    setAccInitial('0');
    setShowAddAccount(false);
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
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-6 py-5">
        <div className="flex flex-wrap items-center gap-8">
          <div>
            <p className="text-xs text-slate-500">Saldo total conciliado</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
              {formatBRL(totalRealized)}
            </p>
          </div>
          <div className="border-l border-slate-200 pl-8">
            <p className="text-xs text-slate-500">Saldo previsto ({formatMonthLong(monthKey)})</p>
            <p
              className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                totalProjected < 0 ? 'text-red-600' : 'text-teal-700'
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              Transferir entre Contas
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddAccount(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Nova Conta
          </button>
        </div>
      </section>

      {/* Account List with Bank Statement Reconciliation */}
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
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Landmark className="h-4 w-4 text-teal-700 shrink-0" aria-hidden="true" />
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">{account.name}</h2>
                      <p className="text-xs text-slate-500">{account.institution}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onGoToExpenses}
                    className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                  >
                    Ver extrato
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-100 py-4">
                  <div>
                    <p className="text-xs text-slate-500">Saldo atual (conciliado)</p>
                    <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
                      {formatBRL(balances.realizedBalance)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Saldo previsto fim do mês</p>
                    <p
                      className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                        balances.projectedBalance < 0 ? 'text-red-600' : 'text-teal-700'
                      }`}
                    >
                      {formatBRL(balances.projectedBalance)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-4 text-xs text-slate-600">
                  <div>
                    <span>A receber pendente: </span>
                    <strong className="font-mono tabular-nums text-emerald-700">
                      +{formatBRL(balances.pendingIncomes)}
                    </strong>
                  </div>
                  <div>
                    <span>A pagar (contas + faturas): </span>
                    <strong className="font-mono tabular-nums text-slate-900">
                      -{formatBRL(balances.pendingOutflows)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Bank Statement Reconciliation Check */}
              <div className="mt-5 border-t border-slate-200 pt-4">
                <label
                  htmlFor={`reconcile-${account.id}`}
                  className="block text-xs font-medium text-slate-700"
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
                    className="flex-1 min-w-[150px] rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!hasValidStatement}
                    onClick={() => {
                      if (hasValidStatement) onUpdateReconciliation(account.id, parsedStatement);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                  >
                    Registrar conferência
                  </button>
                </div>

                {diff !== null && (
                  <p
                    className={`mt-2 flex items-center gap-1.5 text-xs ${
                      Math.abs(diff) < 0.01 ? 'text-emerald-700 font-medium' : 'text-amber-700'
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
                  <p className="mt-1 text-[11px] text-slate-400">
                    Última conferência registrada em {formatFullDate(account.lastReconciledAt)}
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Add Account Modal */}
      {showAddAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-account-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="add-account-title" className="text-base font-semibold text-slate-900">
                Nova Conta Corrente
              </h3>
              <button
                type="button"
                onClick={() => setShowAddAccount(false)}
                aria-label="Fechar cadastro de conta"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddAccount} className="space-y-4 px-6 py-5">
              <div>
                <label htmlFor="acc-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nome da conta
                </label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder="Ex.: Conta Salário Bradesco"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="acc-bank" className="block text-xs font-medium text-slate-700 mb-1">
                  Instituição financeira
                </label>
                <input
                  id="acc-bank"
                  type="text"
                  value={accBank}
                  onChange={(e) => setAccBank(e.target.value)}
                  placeholder="Ex.: Bradesco, Inter, Santander"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="acc-initial" className="block text-xs font-medium text-slate-700 mb-1">
                  Saldo inicial (R$)
                </label>
                <input
                  id="acc-initial"
                  type="text"
                  inputMode="decimal"
                  required
                  value={accInitial}
                  onChange={(e) => setAccInitial(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddAccount(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                  Criar Conta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {showTransfer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="transfer-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="transfer-modal-title" className="text-base font-semibold text-slate-900">
                Transferência entre Contas
              </h3>
              <button
                type="button"
                onClick={() => setShowTransfer(false)}
                aria-label="Fechar transferência"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleTransferSubmit} className="space-y-4 px-6 py-5">
              <div>
                <label htmlFor="tr-from" className="block text-xs font-medium text-slate-700 mb-1">
                  Conta de origem
                </label>
                <select
                  id="tr-from"
                  value={fromAccId}
                  onChange={(e) => setFromAccId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  {state.accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tr-to" className="block text-xs font-medium text-slate-700 mb-1">
                  Conta de destino
                </label>
                <select
                  id="tr-to"
                  value={toAccId}
                  onChange={(e) => setToAccId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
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
                  <label htmlFor="tr-val" className="block text-xs font-medium text-slate-700 mb-1">
                    Valor (R$)
                  </label>
                  <input
                    id="tr-val"
                    type="text"
                    inputMode="decimal"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="tr-date" className="block text-xs font-medium text-slate-700 mb-1">
                    Data
                  </label>
                  <input
                    id="tr-date"
                    type="date"
                    value={transferDate}
                    onChange={(e) => setTransferDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900"
                  />
                </div>
              </div>
              {transferError && (
                <p className="text-xs font-medium text-red-600" role="alert">
                  {transferError}
                </p>
              )}
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowTransfer(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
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
