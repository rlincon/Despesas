import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  Loader2,
  X,
} from 'lucide-react';
import {
  buildEasySpreadsheetTransactions,
  getAllEasyTransactionIds,
  getEasyInstallmentPlans,
  getEasySpreadsheetCounts,
} from '../data/easySpreadsheetImport';
import type { AppState, Transaction } from '../types/finance';
import { formatBRL, formatMonthShort, formatShortDate } from '../utils/format';

interface EasyImportBannerProps {
  state: AppState;
  isCloudMode: boolean;
  onImportBatch: (entries: Transaction[]) => Promise<number>;
  onGoToExpenses: (targetMonthKey?: string) => void;
}

const DISMISS_STORAGE_KEY = 'ploutos_easy_import_dismissed_v1';

export function EasyImportBanner({
  state,
  isCloudMode,
  onImportBatch,
  onGoToExpenses,
}: EasyImportBannerProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [includeNovember, setIncludeNovember] = useState(true);
  const [includeFutureInstallments, setIncludeFutureInstallments] = useState(true);
  const [selectedAccountId, setSelectedAccountId] = useState<string>(
    () => state.accounts[0]?.id ?? 'acc-principal',
  );
  const [importing, setImporting] = useState(false);
  const [importedCount, setImportedCount] = useState<number | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const effectiveAccountId = useMemo(() => {
    if (state.accounts.some((a) => a.id === selectedAccountId)) {
      return selectedAccountId;
    }
    return state.accounts[0]?.id ?? 'acc-principal';
  }, [selectedAccountId, state.accounts]);

  const counts = useMemo(() => getEasySpreadsheetCounts(), []);
  const installmentPlans = useMemo(() => getEasyInstallmentPlans(), []);
  const allEasyIds = useMemo(() => getAllEasyTransactionIds(), []);

  const existingIds = useMemo(
    () => new Set(state.transactions.map((t) => t.id)),
    [state.transactions],
  );

  const alreadyImportedCount = useMemo(
    () => allEasyIds.filter((id) => existingIds.has(id)).length,
    [allEasyIds, existingIds],
  );

  const pendingFullCount = allEasyIds.length - alreadyImportedCount;

  const previewTransactions = useMemo(
    () =>
      buildEasySpreadsheetTransactions({
        accountId: effectiveAccountId,
        categories: state.categories,
        includeNovember,
        includeFutureInstallments,
      }),
    [effectiveAccountId, state.categories, includeNovember, includeFutureInstallments],
  );

  const newPreviewTransactions = useMemo(
    () => previewTransactions.filter((t) => !existingIds.has(t.id)),
    [previewTransactions, existingIds],
  );

  const directPreviewItems = useMemo(
    () =>
      buildEasySpreadsheetTransactions({
        accountId: effectiveAccountId,
        categories: state.categories,
        includeNovember,
        includeFutureInstallments: false,
      }),
    [effectiveAccountId, state.categories, includeNovember],
  );

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, 'true');
    } catch {
      // ignore
    }
  }

  async function runImport(customList?: Transaction[]) {
    const entries =
      customList ??
      buildEasySpreadsheetTransactions({
        accountId: effectiveAccountId,
        categories: state.categories,
        includeNovember: true,
        includeFutureInstallments: true,
      });

    if (entries.length === 0) return;

    setImporting(true);
    setImportError(null);
    try {
      const inserted = await onImportBatch(entries);
      setImportedCount(inserted);
      setModalOpen(false);
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar os lançamentos agora. Tente novamente.',
      );
    } finally {
      setImporting(false);
    }
  }

  // Success confirmation right after importing
  if (importedCount !== null) {
    return (
      <section
        role="status"
        className="mb-5 rounded-2xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/90 dark:bg-emerald-500/10 px-4 py-3.5 sm:px-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="text-sm font-semibold text-emerald-950 dark:text-emerald-100">
                {importedCount > 0
                  ? `${importedCount} lançamentos da planilha EASY salvos no PLOÚTOS!`
                  : 'Todas as contas da planilha EASY já estavam lançadas.'}
              </p>
              <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300/90">
                {isCloudMode
                  ? 'Sincronizado na sua conta Firebase (Novembro/26, Dezembro/26 e parcelas futuras até Mar/2030).'
                  : 'Salvo neste dispositivo (Novembro/26, Dezembro/26 e parcelas futuras até Mar/2030).'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onGoToExpenses('2026-12')}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
            >
              Ver Dezembro/26
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setImportedCount(null);
                handleDismiss();
              }}
              aria-label="Fechar aviso"
              className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Hide once all items are already imported or explicitly dismissed
  if (pendingFullCount <= 0 || dismissed) {
    return null;
  }

  return (
    <>
      <section className="mb-5 rounded-2xl border border-amber-300/60 dark:border-amber-500/30 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md px-4 py-3.5 sm:px-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Planilha EASY pronta para lançar no PLOÚTOS
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>{counts.directCount} lançamentos</strong> de Nov/Dez 2026 (2 receitas + 31
                despesas, com status Pago/Recebido preservado) e{' '}
                <strong>{counts.futureInstallmentsCount} parcelas futuras</strong> dos 9
                parcelamentos até Mar/2030.
              </p>
              {importError && (
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                  {importError}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              disabled={importing}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              Revisar itens
            </button>
            <button
              type="button"
              onClick={() => void runImport()}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              {importing ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Lançando...
                </>
              ) : (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Lançar todas ({pendingFullCount})
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              disabled={importing}
              aria-label="Ocultar painel de importação"
              title="Ocultar"
              className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>

      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-xs p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="easy-import-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !importing) setModalOpen(false);
            }}
          >
            <div className="flex flex-col w-full sm:max-w-2xl max-h-[92dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
              {/* Header */}
              <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
                <div>
                  <h3
                    id="easy-import-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-white"
                  >
                    Lançar contas da planilha EASY
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Confira a conta de destino, parcelas futuras e itens antes de confirmar
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !importing && setModalOpen(false)}
                  aria-label="Fechar"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Scrollable body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-5">
                {/* Account & Options */}
                <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
                  <div>
                    <label
                      htmlFor="easy-import-account"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                    >
                      Conta bancária dos lançamentos
                    </label>
                    <select
                      id="easy-import-account"
                      value={effectiveAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                    >
                      {state.accounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({acc.institution})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2 pt-1">
                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeNovember}
                        onChange={(e) => setIncludeNovember(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        <strong>Incluir {counts.novemberCount} contas de Novembro/2026</strong>{' '}
                        (atrasadas do mês 11 e aguardando prorrogação/renegociação)
                      </span>
                    </label>

                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeFutureInstallments}
                        onChange={(e) => setIncludeFutureInstallments(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        <strong>
                          Lançar automaticamente {counts.futureInstallmentsCount} parcelas futuras
                        </strong>{' '}
                        dos {installmentPlans.length} parcelamentos identificados (Jan/2027 até
                        Mar/2030)
                      </span>
                    </label>
                  </div>
                </div>

                {/* Future Installments Analysis */}
                <div>
                  <div className="flex items-center gap-2 mb-2.5">
                    <CalendarClock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Parcelas futuras identificadas ({installmentPlans.length} contas)
                    </h4>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    {installmentPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                          includeFutureInstallments
                            ? 'bg-white dark:bg-slate-900/40'
                            : 'bg-slate-50 dark:bg-slate-900/20 opacity-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {plan.description}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Atual {plan.currentInstallment}/{plan.totalInstallments} ·{' '}
                            <strong className="text-slate-700 dark:text-slate-200">
                              +{plan.futureCount}{' '}
                              {plan.futureCount === 1 ? 'parcela' : 'parcelas'}
                            </strong>{' '}
                            ({plan.currentInstallment + 1}/{plan.totalInstallments} até{' '}
                            {plan.totalInstallments}/{plan.totalInstallments} ·{' '}
                            {formatMonthShort(plan.firstFutureMonth)} a{' '}
                            {formatMonthShort(plan.lastFutureMonth)})
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono tabular-nums">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatBRL(plan.amount)}/mês
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Restam {formatBRL(plan.futureTotal)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Direct Spreadsheet Rows (Nov & Dec 2026) */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2.5">
                    Lançamentos diretos da planilha ({directPreviewItems.length})
                  </h4>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    {directPreviewItems.map((tx) => (
                      <div
                        key={tx.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs bg-white dark:bg-slate-900/40"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {tx.description}
                            {tx.installmentNumber && tx.installmentTotal ? (
                              <span className="ml-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                ({tx.installmentNumber}/{tx.installmentTotal})
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatShortDate(tx.date)} ·{' '}
                            {tx.paid ? (
                              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                {tx.kind === 'income' ? 'Recebido' : 'Pago'}
                              </span>
                            ) : (
                              <span>Em aberto</span>
                            )}
                            {tx.notes ? ` · ${tx.notes}` : ''}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-mono font-semibold tabular-nums ${
                            tx.kind === 'income'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {tx.kind === 'income' ? '+' : '-'}
                          {formatBRL(tx.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {importError && (
                  <p className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                    {importError}
                  </p>
                )}
              </div>

              {/* Pinned mobile-safe footer */}
              <div className="shrink-0 flex items-center justify-end gap-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => !importing && setModalOpen(false)}
                  disabled={importing}
                  className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void runImport(newPreviewTransactions)}
                  disabled={importing || newPreviewTransactions.length === 0}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 px-5 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  {importing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    `Lançar ${newPreviewTransactions.length} contas`
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
