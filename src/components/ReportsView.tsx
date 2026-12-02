import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { AppState, Category } from '../types/finance';
import {
  getCategoryBreakdown,
  getDailyBalanceSeries,
  getFutureCommitments,
  getMonthlyCashFlowSeries,
} from '../utils/finance';
import { formatBRL, formatMonthLong } from '../utils/format';
import {
  CategoryDonutChart,
  DailyBalanceChart,
  FutureCommitmentsChart,
  MonthlyCashFlowChart,
} from './charts/CashFlowCharts';

const COLOR_SWATCHES = ['#0F766E', '#0284C7', '#D97706', '#E11D48', '#4F46E5', '#9333EA', '#059669', '#475569'];

interface ReportsViewProps {
  state: AppState;
  monthKey: string;
  referenceDate: string;
  onSelectMonth: (monthKey: string) => void;
  onAddCategory: (category: Omit<Category, 'id'>) => void;
  onUpdateCategoryBudget: (categoryId: string, budget: number) => void;
}

export function ReportsView({
  state,
  monthKey,
  referenceDate,
  onSelectMonth,
  onAddCategory,
  onUpdateCategoryBudget,
}: ReportsViewProps) {
  const [breakdownMode, setBreakdownMode] = useState<'competencia' | 'caixa'>('competencia');
  const [newCatName, setNewCatName] = useState('');
  const [newCatBudget, setNewCatBudget] = useState('400');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});

  const cashFlowSeries = useMemo(
    () => getMonthlyCashFlowSeries(state, monthKey, referenceDate, 2, 3),
    [state, monthKey, referenceDate],
  );
  const dailySeries = useMemo(
    () => getDailyBalanceSeries(state, monthKey, referenceDate),
    [state, monthKey, referenceDate],
  );
  const categoryBreakdown = useMemo(
    () => getCategoryBreakdown(state, monthKey, referenceDate, breakdownMode),
    [state, monthKey, referenceDate, breakdownMode],
  );
  const commitments = useMemo(
    () => getFutureCommitments(state, monthKey, 6),
    [state, monthKey],
  );

  const totalCategorySpending = categoryBreakdown.reduce((s, c) => s + c.amount, 0);
  const currentMonthFlow = cashFlowSeries.find((m) => m.monthKey === monthKey);
  const savingsRate =
    currentMonthFlow && currentMonthFlow.incomes > 0
      ? Math.round((currentMonthFlow.net / currentMonthFlow.incomes) * 1000) / 10
      : 0;
  const minDailyBalance = dailySeries.reduce(
    (min, pt) => (pt.balance < min.balance ? pt : min),
    dailySeries[0] ?? { day: 1, date: `${monthKey}-01`, balance: 0, inflows: 0, outflows: 0 },
  );

  const expenseCategories = state.categories.filter(
    (c) => c.kind === 'expense' && c.id !== 'cat-fatura',
  );

  function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const parsedBudget = Number(newCatBudget.replace(/\./g, '').replace(',', '.')) || 0;
    onAddCategory({
      name: newCatName.trim(),
      color: newCatColor,
      budget: parsedBudget,
      kind: 'expense',
    });
    setNewCatName('');
    setNewCatBudget('400');
  }

  return (
    <div className="space-y-6">
      {/* Executive Cash Flow Highlights */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-slate-500">Taxa de economia ({formatMonthLong(monthKey)})</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              savingsRate >= 0 ? 'text-emerald-700' : 'text-red-600'
            }`}
          >
            {savingsRate.toFixed(1)}%
          </p>
          <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Resultado: {formatBRL(currentMonthFlow?.net ?? 0, { signed: true })}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Menor saldo previsto no mês</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              minDailyBalance.balance < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatBRL(minDailyBalance.balance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            No dia {String(minDailyBalance.day).padStart(2, '0')} do mês
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500">Comprometido no próximo mês</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
            {formatBRL(commitments[1]?.total ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Soma de contas fixas e parcelas ativas
          </p>
        </div>
      </section>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Fluxo de Caixa Mensal (6 meses)
          </h2>
          <p className="mt-0.5 mb-4 text-xs text-slate-500">
            Comparativo entre receitas, saídas diretas em conta e faturas de cartão de crédito
          </p>
          <MonthlyCashFlowChart
            data={cashFlowSeries}
            selectedMonthKey={monthKey}
            onSelectMonth={onSelectMonth}
          />
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-base font-semibold text-slate-900">
            Evolução do Saldo Diário ({formatMonthLong(monthKey)})
          </h2>
          <p className="mt-0.5 mb-4 text-xs text-slate-500">
            Acompanhe o caixa dia a dia para antecipar apertos antes dos vencimentos
          </p>
          <DailyBalanceChart data={dailySeries} referenceDate={referenceDate} />
        </section>
      </div>

      {/* Category Distribution + Future Commitments */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Gastos por Categoria ({formatMonthLong(monthKey)})
              </h2>
              <p className="text-xs text-slate-500">
                {breakdownMode === 'competencia'
                  ? 'Consumo real: inclui cada compra do cartão na sua categoria sem duplicar a fatura'
                  : 'Visão de caixa: mostra despesas diretas e o total consolidado das faturas'}
              </p>
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setBreakdownMode('competencia')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  breakdownMode === 'competencia'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Consumo real
              </button>
              <button
                type="button"
                onClick={() => setBreakdownMode('caixa')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  breakdownMode === 'caixa'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Saída de caixa
              </button>
            </div>
          </div>

          {categoryBreakdown.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Nenhuma despesa registrada neste mês para exibir o gráfico de categorias.
            </p>
          ) : (
            <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[200px_1fr]">
              <CategoryDonutChart items={categoryBreakdown} total={totalCategorySpending} />

              <div className="space-y-3.5">
                {categoryBreakdown.map((item) => {
                  const overBudget = item.budget > 0 && item.amount > item.budget;
                  return (
                    <div key={item.categoryId} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                            style={{ backgroundColor: item.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-slate-800 truncate">{item.name}</span>
                          <span className="text-slate-400">
                            {item.count} {item.count === 1 ? 'item' : 'itens'}
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-right shrink-0">
                          <span className="font-semibold text-slate-900">
                            {formatBRL(item.amount)}
                          </span>
                          {item.budget > 0 && (
                            <span
                              className={`ml-1.5 ${
                                overBudget ? 'text-red-600 font-medium' : 'text-slate-400'
                              }`}
                            >
                              / {formatBRL(item.budget)}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(
                              100,
                              item.budget > 0 ? item.budgetPercent : item.sharePercent,
                            )}%`,
                            backgroundColor: overBudget ? '#DC2626' : item.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-6 xl:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">
            Comprometimento Futuro (6 meses)
          </h2>
          <p className="mt-0.5 mb-5 text-xs text-slate-500">
            Parcelas e despesas recorrentes já agendadas automaticamente nos próximos meses
          </p>
          <FutureCommitmentsChart data={commitments} />
        </section>
      </div>

      {/* Category & Budget Configuration */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Categorias e Metas Mensais
            </h2>
            <p className="text-xs text-slate-500">
              Crie novas categorias ou ajuste o limite mensal de cada grupo de gastos
            </p>
          </div>
        </div>

        <form
          onSubmit={handleAddCategory}
          className="mb-5 flex flex-wrap items-end gap-3 border-b border-slate-200 pb-5"
        >
          <div className="flex-1 min-w-[180px]">
            <label htmlFor="new-cat-name" className="block text-xs font-medium text-slate-700 mb-1">
              Nova categoria
            </label>
            <input
              id="new-cat-name"
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Ex.: Pets, Investimentos, Presentes"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="w-36">
            <label htmlFor="new-cat-budget" className="block text-xs font-medium text-slate-700 mb-1">
              Meta mensal (R$)
            </label>
            <input
              id="new-cat-budget"
              type="text"
              inputMode="decimal"
              value={newCatBudget}
              onChange={(e) => setNewCatBudget(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Cor</span>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewCatColor(swatch)}
                  aria-label={`Selecionar cor ${swatch}`}
                  className={`h-6 w-6 rounded-md transition-transform ${
                    newCatColor === swatch ? 'ring-2 ring-slate-900 ring-offset-1 scale-105' : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar Categoria
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {expenseCategories.map((cat) => {
            const draft = budgetDrafts[cat.id] ?? String(cat.budget);
            return (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3 w-3 rounded-[2px] shrink-0"
                    style={{ backgroundColor: cat.color }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-slate-800 truncate">{cat.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label htmlFor={`budget-${cat.id}`} className="sr-only">
                    Meta mensal para {cat.name}
                  </label>
                  <input
                    id={`budget-${cat.id}`}
                    type="text"
                    inputMode="decimal"
                    value={draft}
                    onChange={(e) =>
                      setBudgetDrafts((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    onBlur={() => {
                      const val = Number(draft.replace(/\./g, '').replace(',', '.'));
                      if (Number.isFinite(val) && val >= 0) {
                        onUpdateCategoryBudget(cat.id, val);
                      }
                    }}
                    className="w-24 rounded border border-slate-200 px-2 py-1 text-right font-mono text-xs tabular-nums text-slate-800 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
