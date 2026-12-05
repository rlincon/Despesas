import { useMemo, useState } from 'react';
import { ArrowRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { AppState, Category, NavTab } from '../types/finance';
import type { UpdateCategoryPayload } from '../store/useFinanceStore';
import { INVOICE_CATEGORY_ID } from '../utils/finance';
import { formatBRL, formatMonthLong, getMonthKeyFromDate } from '../utils/format';

const COLOR_SWATCHES = [
  '#10B981',
  '#059669',
  '#0EA5E9',
  '#3B82F6',
  '#6366F1',
  '#9333EA',
  '#D97706',
  '#F59E0B',
  '#E11D48',
  '#F43F5E',
  '#14B8A6',
  '#64748B',
];

interface CategoriesViewProps {
  state: AppState;
  monthKey: string;
  onAddCategory: (category: Omit<Category, 'id'>) => void;
  onUpdateCategory: (categoryId: string, payload: UpdateCategoryPayload) => void;
  onDeleteCategory: (categoryId: string, reassignToCategoryId?: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export function CategoriesView({
  state,
  monthKey,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onNavigate,
}: CategoriesViewProps) {
  const [kindFilter, setKindFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [kindInput, setKindInput] = useState<'expense' | 'income'>('expense');
  const [colorInput, setColorInput] = useState(COLOR_SWATCHES[0]);
  const [formError, setFormError] = useState('');

  // Delete confirmation modal state
  const [deletingCat, setDeletingCat] = useState<Category | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState('');

  // Exclude internal invoice payment system category from user CRUD list
  const editableCategories = useMemo(
    () =>
      state.categories
        .filter((c) => c.id !== INVOICE_CATEGORY_ID)
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')),
    [state.categories],
  );

  // Usage counts (all time) & totals in selected month per category
  const categoryStats = useMemo(() => {
    const map = new Map<string, { totalCount: number; monthTotal: number }>();

    const touch = (catId: string, monthAmount: number) => {
      const cur = map.get(catId) ?? { totalCount: 0, monthTotal: 0 };
      cur.totalCount += 1;
      cur.monthTotal += monthAmount;
      map.set(catId, cur);
    };

    for (const tx of state.transactions) {
      if (tx.kind !== 'expense' && tx.kind !== 'income') continue;
      const inMonth = getMonthKeyFromDate(tx.date) === monthKey;
      touch(tx.categoryId, inMonth ? tx.amount : 0);
    }

    for (const purchase of state.cardPurchases) {
      const inMonth = purchase.invoiceMonth === monthKey;
      touch(purchase.categoryId, inMonth ? purchase.amount : 0);
    }

    return map;
  }, [state.transactions, state.cardPurchases, monthKey]);

  const expenseCategories = useMemo(
    () => editableCategories.filter((c) => c.kind === 'expense'),
    [editableCategories],
  );

  const incomeCategories = useMemo(
    () => editableCategories.filter((c) => c.kind === 'income'),
    [editableCategories],
  );

  const normalizedSearch = search.trim().toLowerCase();

  const filteredIncome = useMemo(
    () =>
      incomeCategories.filter(
        (c) => !normalizedSearch || c.name.toLowerCase().includes(normalizedSearch),
      ),
    [incomeCategories, normalizedSearch],
  );

  const filteredExpense = useMemo(
    () =>
      expenseCategories.filter(
        (c) => !normalizedSearch || c.name.toLowerCase().includes(normalizedSearch),
      ),
    [expenseCategories, normalizedSearch],
  );

  function openCreateModal(defaultKind: 'expense' | 'income' = 'expense') {
    setEditingCat(null);
    setNameInput('');
    setKindInput(defaultKind);
    setColorInput(defaultKind === 'income' ? COLOR_SWATCHES[0] : COLOR_SWATCHES[6]);
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(cat: Category) {
    setEditingCat(cat);
    setNameInput(cat.name);
    setKindInput(cat.kind);
    setColorInput(cat.color);
    setFormError('');
    setModalOpen(true);
  }

  function handleSaveCategory(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setFormError('Informe o nome da categoria.');
      return;
    }

    const duplicate = editableCategories.some(
      (c) =>
        c.id !== editingCat?.id &&
        c.kind === (editingCat ? editingCat.kind : kindInput) &&
        c.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      setFormError('Já existe uma categoria com este nome neste tipo.');
      return;
    }

    if (editingCat) {
      onUpdateCategory(editingCat.id, {
        name: trimmed,
        color: colorInput,
        budget: editingCat.budget,
      });
    } else {
      onAddCategory({
        name: trimmed,
        color: colorInput,
        budget: 0,
        kind: kindInput,
      });
    }

    setModalOpen(false);
    setEditingCat(null);
  }

  function openDeleteModal(cat: Category) {
    setDeletingCat(cat);
    const alternatives = editableCategories.filter(
      (c) => c.kind === cat.kind && c.id !== cat.id,
    );
    setReassignTargetId(alternatives[0]?.id ?? '');
  }

  function confirmDelete() {
    if (!deletingCat) return;
    const usage = categoryStats.get(deletingCat.id)?.totalCount ?? 0;
    onDeleteCategory(deletingCat.id, usage > 0 ? reassignTargetId || undefined : undefined);
    setDeletingCat(null);
  }

  const deletingUsage = deletingCat ? (categoryStats.get(deletingCat.id)?.totalCount ?? 0) : 0;
  const deletingAlternatives = deletingCat
    ? editableCategories.filter((c) => c.kind === deletingCat.kind && c.id !== deletingCat.id)
    : [];

  function renderCategoryList(
    title: string,
    subtitle: string,
    kind: 'income' | 'expense',
    list: Category[],
  ) {
    const isIncome = kind === 'income';

    return (
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {title}{' '}
              <span className="font-mono text-xs font-normal text-slate-400 dark:text-slate-500">
                ({list.length})
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={() => openCreateModal(kind)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {isIncome ? 'Nova receita' : 'Nova despesa'}
          </button>
        </div>

        {list.length === 0 ? (
          <div className="px-5 py-10 text-center space-y-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {normalizedSearch
                ? 'Nenhuma categoria encontrada para a busca.'
                : isIncome
                  ? 'Nenhum tipo de receita cadastrado. Adicione categorias como Salário, Freelance ou Dividendos.'
                  : 'Nenhum tipo de despesa cadastrado. Adicione apenas as categorias que você usa no dia a dia.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {list.map((cat) => {
              const stat = categoryStats.get(cat.id) ?? { totalCount: 0, monthTotal: 0 };
              return (
                <li
                  key={cat.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className="h-3.5 w-3.5 rounded-[4px] shrink-0 border border-black/10 dark:border-white/15"
                      style={{ backgroundColor: cat.color }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {cat.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {stat.totalCount === 0
                          ? 'Sem lançamentos · pode excluir se não usa'
                          : `${stat.totalCount} ${stat.totalCount === 1 ? 'lançamento' : 'lançamentos'} registrados`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    {stat.monthTotal > 0 && (
                      <div className="text-right mr-1">
                        <p
                          className={`font-mono text-xs font-semibold tabular-nums ${
                            isIncome
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatBRL(stat.monthTotal)}
                        </p>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500">
                          {formatMonthLong(monthKey)}
                        </p>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => openEditModal(cat)}
                      aria-label={`Editar categoria ${cat.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/80 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openDeleteModal(cat)}
                      aria-label={`Excluir categoria ${cat.name}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/60 dark:bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Excluir</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Summary & Actions */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Tipos de Despesas e Receitas
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Personalize exatamente as categorias que aparecem ao lançar suas receitas e despesas. Exclua o que você não usa e crie categorias de receita (ex.: Salário, Freelance, Aluguel, Dividendos) para acompanhar quanto entrou de cada fonte nos gráficos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Ver gráficos
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => openCreateModal(kindFilter === 'income' ? 'income' : 'expense')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nova Categoria
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 dark:border-slate-800 pt-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
            {[
              { id: 'all' as const, label: `Todas (${editableCategories.length})` },
              { id: 'income' as const, label: `Receitas (${incomeCategories.length})` },
              { id: 'expense' as const, label: `Despesas (${expenseCategories.length})` },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKindFilter(opt.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  kindFilter === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar categoria..."
              aria-label="Buscar categoria"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Income & Expense Category Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        {(kindFilter === 'all' || kindFilter === 'income') &&
          renderCategoryList(
            'Tipos de Receitas',
            'Fontes de entrada para acompanhar quanto entrou de cada receita nos gráficos',
            'income',
            filteredIncome,
          )}

        {(kindFilter === 'all' || kindFilter === 'expense') &&
          renderCategoryList(
            'Tipos de Despesas',
            'Categorias disponíveis ao lançar despesas da conta e compras no cartão',
            'expense',
            filteredExpense,
          )}
      </div>

      {/* Create / Edit Category Modal (mobile-safe bottom sheet) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cat-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
            <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3.5 sm:py-4">
              <h3 id="cat-modal-title" className="text-base font-semibold text-slate-900 dark:text-white">
                {editingCat ? 'Editar Categoria' : 'Nova Categoria'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Fechar modal de categoria"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-4 px-4 sm:px-6 py-4 sm:py-5">
                {!editingCat ? (
                  <div>
                    <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Tipo de lançamento
                    </span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 dark:bg-slate-900 p-1">
                      {[
                        { id: 'expense' as const, label: 'Despesa (Saída)' },
                        { id: 'income' as const, label: 'Receita (Entrada)' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setKindInput(opt.id);
                            setFormError('');
                          }}
                          className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                            kindInput === opt.id
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tipo:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {editingCat.kind === 'income' ? 'Receita (Entrada)' : 'Despesa (Saída)'}
                    </strong>
                  </p>
                )}

                <div>
                  <label
                    htmlFor="cat-name-input"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Nome da categoria
                  </label>
                  <input
                    id="cat-name-input"
                    type="text"
                    value={nameInput}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      setFormError('');
                    }}
                    placeholder={
                      kindInput === 'income'
                        ? 'Ex.: Salário, Freelance, Dividendos, Aluguel Recebido'
                        : 'Ex.: Mercado, Combustível, Pets, Academia'
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Cor no gráfico
                  </span>
                  <div className="grid grid-cols-6 gap-2.5">
                    {COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setColorInput(swatch)}
                        aria-label={`Selecionar cor ${swatch}`}
                        className={`h-8 w-full rounded-lg transition-transform ${
                          colorInput === swatch
                            ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 dark:ring-offset-[#111827] scale-[1.03]'
                            : 'hover:opacity-90'
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                  </div>
                </div>

                {formError && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400" role="alert">
                    {formError}
                  </p>
                )}
              </div>

              <div className="shrink-0 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 sm:flex-initial rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  {editingCat ? 'Salvar Alterações' : 'Salvar Categoria'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Category Confirmation Dialog */}
      {deletingCat && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-cat-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingCat(null);
          }}
        >
          <div className="flex flex-col w-full sm:max-w-sm max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
            <div className="p-5 sm:p-6 space-y-3 overflow-y-auto">
              <h3 id="delete-cat-title" className="text-base font-semibold text-slate-900 dark:text-white">
                Excluir categoria
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {deletingUsage === 0 ? (
                  <>
                    Deseja excluir <strong className="text-slate-900 dark:text-slate-100">{deletingCat.name}</strong>? Ela deixará de aparecer na lista ao lançar novas {deletingCat.kind === 'income' ? 'receitas' : 'despesas'}.
                  </>
                ) : (
                  <>
                    <strong className="text-slate-900 dark:text-slate-100">{deletingCat.name}</strong> está vinculada a{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {deletingUsage} {deletingUsage === 1 ? 'lançamento' : 'lançamentos'}
                    </strong>
                    .
                  </>
                )}
              </p>

              {deletingUsage > 0 && deletingAlternatives.length > 0 && (
                <div>
                  <label
                    htmlFor="reassign-cat-select"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    Mover lançamentos existentes para:
                  </label>
                  <select
                    id="reassign-cat-select"
                    value={reassignTargetId}
                    onChange={(e) => setReassignTargetId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    {deletingAlternatives.map((alt) => (
                      <option key={alt.id} value={alt.id}>
                        {alt.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="shrink-0 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={() => setDeletingCat(null)}
                className="flex-1 sm:flex-initial rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 sm:py-2 text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="flex-1 sm:flex-initial rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2.5 sm:py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
