import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { AppState, Category } from '../types/finance';
import {
  getCategoryBarBreakdown,
  getMonthlyCashFlowSeries,
} from '../utils/finance';
import { addMonthsToMonthKey, formatBRL, formatMonthLong } from '../utils/format';
import { CategoryBarChart, PeriodBarChart } from './charts/CashFlowCharts';

const COLOR_SWATCHES = ['#10B981', '#0EA5E9', '#F59E0B', '#F43F5E', '#6366F1', '#A855F7', '#14B8A6', '#64748B'];

type PeriodRange = 3 | 6 | 12;
type CategoryScope = 'month' | 'period';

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
}: ReportsViewProps) {
  const [periodRange, setPeriodRange] = useState<PeriodRange>(6);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [categoryScope, setCategoryScope] = useState<CategoryScope>('month');

  // Minimal category creation form
  const [newCatName, setNewCatName] = useState('');
  const [newCatKind, setNewCatKind] = useState<'expense' | 'income'>('expense');
  const [newCatColor, setNewCatColor] = useState(COLOR_SWATCHES[0]);

  const periodSeries = useMemo(() => {
    const monthsBefore = periodRange === 3 ? 1 : periodRange === 6 ? 3 : 8;
    const monthsAfter = periodRange - 1 - monthsBefore;
    return getMonthlyCashFlowSeries(state, monthKey, referenceDate, monthsBefore, monthsAfter);
  }, [state, monthKey, referenceDate, periodRange]);

  const categoryMonthKeys = useMemo(() => {
    if (categoryScope === 'month') return [monthKey];
    return periodSeries.map((p) => p.monthKey);
  }, [categoryScope, monthKey, periodSeries]);

  const categoryBars = useMemo(
    () => getCategoryBarBreakdown(state, categoryMonthKeys, categoryFilter),
    [state, categoryMonthKeys, categoryFilter],
  );

  const periodTotals = useMemo(() => {
    const incomes = periodSeries.reduce((s, p) => s + p.incomes, 0);
    const expenses = periodSeries.reduce((s, p) => s + p.totalOutflows, 0);
    return { incomes, expenses, net: incomes - expenses };
  }, [periodSeries]);

  function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    onAddCategory({
      name: newCatName.trim(),
      color: newCatColor,
      budget: 0,
      kind: newCatKind,
    });
    setNewCatName('');
  }

  const periodLabel =
    periodSeries.length >= 2
      ? `${periodSeries[0].label} até ${periodSeries[periodSeries.length - 1].label}`
      : formatMonthLong(addMonthsToMonthKey(monthKey, 0));

  return (
    <div className="space-y-6">
      {/* Clean Period Summary Strip */}
      <section className="grid grid-cols-1 divide-y divide-slate-200 dark:divide-slate-800 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Receitas no período ({periodRange} meses)
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {formatBRL(periodTotals.incomes)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Despesas no período ({periodRange} meses)
          </p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-600 dark:text-rose-400">
            {formatBRL(periodTotals.expenses)}
          </p>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400">Saldo do período</p>
          <p
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              periodTotals.net >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatBRL(periodTotals.net, { signed: true })}
          </p>
        </div>
      </section>

      {/* Bar Chart 1: Receitas e Despesas por Período */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Despesas e Receitas por Período
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {periodLabel}
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            {([3, 6, 12] as const).map((months) => (
              <button
                key={months}
                type="button"
                onClick={() => setPeriodRange(months)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  periodRange === months
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {months} meses
              </button>
            ))}
          </div>
        </div>

        <PeriodBarChart
          data={periodSeries}
          selectedMonthKey={monthKey}
          onSelectMonth={onSelectMonth}
        />
      </section>

      {/* Bar Chart 2: Despesas e Receitas por Categoria */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Despesas e Receitas por Categoria
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {categoryScope === 'month'
                ? formatMonthLong(monthKey)
                : `Acumulado de ${periodRange} meses (${periodLabel})`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
              {[
                { id: 'month' as const, label: 'Mês atual' },
                { id: 'period' as const, label: `${periodRange} meses` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryScope(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    categoryScope === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
              {[
                { id: 'all' as const, label: 'Todas' },
                { id: 'expense' as const, label: 'Despesas' },
                { id: 'income' as const, label: 'Receitas' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCategoryFilter(opt.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    categoryFilter === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <CategoryBarChart
          items={categoryBars}
          emptyMessage="Nenhuma despesa ou receita registrada no período selecionado."
        />
      </section>

      {/* Compact Category Creator */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
          Nova Categoria
        </h2>
        <form onSubmit={handleAddCategory} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <label htmlFor="new-cat-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nome
            </label>
            <input
              id="new-cat-name"
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder="Ex.: Mercado, Pets, Investimentos"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <div className="w-36">
            <label htmlFor="new-cat-kind" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Tipo
            </label>
            <select
              id="new-cat-kind"
              value={newCatKind}
              onChange={(e) => setNewCatKind(e.target.value as 'expense' | 'income')}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value="expense">Despesa</option>
              <option value="income">Receita</option>
            </select>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Cor
            </span>
            <div className="flex items-center gap-1.5">
              {COLOR_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewCatColor(swatch)}
                  aria-label={`Selecionar cor ${swatch}`}
                  className={`h-6 w-6 rounded-md transition-transform ${
                    newCatColor === swatch
                      ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1 dark:ring-offset-[#111827] scale-105'
                      : ''
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Adicionar
          </button>
        </form>
      </section>
    </div>
  );
}
