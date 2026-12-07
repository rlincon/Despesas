import type { Category, RecurrenceMode, Transaction } from '../types/finance';
import { INVOICE_CATEGORY_ID } from '../utils/finance';
import { addMonthsToMonthKey, buildClampedDate, roundCents } from '../utils/format';

export type EasyCategoryHint =
  | 'moradia'
  | 'transporte'
  | 'assinaturas'
  | 'casa'
  | 'outros'
  | 'salario'
  | 'extras';

export interface EasyInstallmentPlanSummary {
  id: string;
  description: string;
  amount: number;
  currentInstallment: number;
  totalInstallments: number;
  futureCount: number;
  firstFutureMonth: string; // YYYY-MM
  lastFutureMonth: string; // YYYY-MM
  futureTotal: number;
}

interface RawEasyItem {
  key: string;
  description: string;
  kind: 'expense' | 'income';
  amount: number;
  date: string; // YYYY-MM-DD
  paid: boolean;
  recurrenceMode: RecurrenceMode;
  categoryHint: EasyCategoryHint;
  notes?: string;
  /** When set, also generates remaining installments from currentInstallment + 1 .. totalInstallments */
  installment?: {
    seriesId: string;
    current: number;
    total: number;
    futureNotes?: string;
  };
}

/**
 * Exact transcription of the user's EASY spreadsheet (Nov/2026 & Dec/2026)
 * plus automatic projection of every remaining installment plan.
 */
const RAW_EASY_ITEMS: RawEasyItem[] = [
  // ================= NOVEMBRO 2026 (7 contas) =================
  {
    key: 'nov_relogio_perfume',
    description: 'Relógio / Perfume',
    kind: 'expense',
    amount: 65.0,
    date: '2026-11-07',
    paid: false,
    recurrenceMode: 'single',
    categoryHint: 'outros',
    notes: 'ATRASADA MÊS 11',
  },
  {
    key: 'nov_agua_azul',
    description: 'Água Azul',
    kind: 'expense',
    amount: 220.0,
    date: '2026-11-09',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
    notes: 'ATRASADA MÊS 11',
  },
  {
    key: 'nov_prestacao_casa',
    description: 'Prestação Casa',
    kind: 'expense',
    amount: 1120.5,
    date: '2026-11-10',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
    notes: 'Aguardar + · RENEGOCIADO PARA MARÇO 27',
  },
  {
    key: 'nov_sanepar',
    description: 'Sanepar',
    kind: 'expense',
    amount: 200.0,
    date: '2026-11-20',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
    notes: 'ATRASADA MÊS 11',
  },
  {
    key: 'nov_copel',
    description: 'Copel',
    kind: 'expense',
    amount: 590.0,
    date: '2026-11-20',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
    notes: 'ATRASADA MÊS 11',
  },
  {
    key: 'nov_consorcio',
    description: 'Consórcio',
    kind: 'expense',
    amount: 890.0,
    date: '2026-11-30',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'transporte',
    notes: 'ATRASADA MÊS 11',
  },
  {
    key: 'nov_imposto_renda',
    description: 'Imposto de Renda',
    kind: 'expense',
    amount: 687.0,
    date: '2026-11-30',
    paid: false,
    recurrenceMode: 'single',
    categoryHint: 'outros',
    notes: 'Parcela 6/8 · Aguardar + · Prorrogou devido calamidade pública',
  },

  // ================= DEZEMBRO 2026 (26 contas) =================
  {
    key: 'dec_sportcenter',
    description: 'SportCenter',
    kind: 'expense',
    amount: 221.02,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'single',
    categoryHint: 'outros',
  },
  {
    key: 'dec_emp_mercadopago',
    description: 'Empréstimo Mercado Pago',
    kind: 'expense',
    amount: 208.55,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'outros',
    installment: {
      seriesId: 'ser_easy_emp_mp',
      current: 7,
      total: 12,
    },
  },
  {
    key: 'dec_emp_pagseguro',
    description: 'Empréstimo PagSeguro',
    kind: 'expense',
    amount: 109.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'outros',
    installment: {
      seriesId: 'ser_easy_emp_pagseguro',
      current: 7,
      total: 12,
    },
  },
  {
    key: 'dec_emp_nubank_273',
    description: 'Empréstimo Nubank (R$ 273,31)',
    kind: 'expense',
    amount: 273.31,
    date: '2026-12-05',
    paid: true,
    recurrenceMode: 'installment',
    categoryHint: 'outros',
    installment: {
      seriesId: 'ser_easy_emp_nubank_273',
      current: 4,
      total: 24,
    },
  },
  {
    key: 'dec_emp_nubank_114',
    description: 'Empréstimo Nubank (R$ 114,08)',
    kind: 'expense',
    amount: 114.08,
    date: '2026-12-05',
    paid: true,
    recurrenceMode: 'installment',
    categoryHint: 'outros',
    installment: {
      seriesId: 'ser_easy_emp_nubank_114',
      current: 5,
      total: 24,
    },
  },
  {
    key: 'dec_telefone_vivo',
    description: 'Telefone VIVO',
    kind: 'expense',
    amount: 65.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'assinaturas',
  },
  {
    key: 'dec_ired',
    description: 'Ired',
    kind: 'expense',
    amount: 120.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'assinaturas',
  },
  {
    key: 'dec_relogio_perfume',
    description: 'Relógio / Perfume',
    kind: 'expense',
    amount: 65.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'single',
    categoryHint: 'outros',
  },
  {
    key: 'dec_fusion',
    description: 'Fusion',
    kind: 'expense',
    amount: 972.34,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'transporte',
    installment: {
      seriesId: 'ser_easy_fusion',
      current: 13,
      total: 36,
    },
  },
  {
    key: 'dec_salario_tom',
    description: 'Salário TOM',
    kind: 'income',
    amount: 2830.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'salario',
  },
  {
    key: 'dec_tablet',
    description: 'Tablet',
    kind: 'expense',
    amount: 190.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'casa',
    installment: {
      seriesId: 'ser_easy_tablet',
      current: 5,
      total: 12,
    },
  },
  {
    key: 'dec_agua_azul',
    description: 'Água Azul',
    kind: 'expense',
    amount: 220.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
  },
  {
    key: 'dec_shoppee',
    description: 'Shopee',
    kind: 'expense',
    amount: 600.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'single',
    categoryHint: 'outros',
  },
  {
    key: 'dec_material_construcao',
    description: 'Material Construção',
    kind: 'expense',
    amount: 195.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'moradia',
    installment: {
      seriesId: 'ser_easy_material',
      current: 5,
      total: 6,
    },
  },
  {
    key: 'dec_pai',
    description: 'Pai',
    kind: 'expense',
    amount: 150.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'outros',
  },
  {
    key: 'dec_sky',
    description: 'Sky',
    kind: 'expense',
    amount: 30.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'assinaturas',
  },
  {
    key: 'dec_timfibra',
    description: 'TimFibra',
    kind: 'expense',
    amount: 119.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'assinaturas',
  },
  {
    key: 'dec_telefone_tablet_tim',
    description: 'Telefone Tablet Tim',
    kind: 'expense',
    amount: 49.9,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'assinaturas',
  },
  {
    key: 'dec_cartao_vr',
    description: 'Cartão VR',
    kind: 'income',
    amount: 1108.0,
    date: '2026-12-04',
    paid: true,
    recurrenceMode: 'fixed',
    categoryHint: 'extras',
  },
  {
    key: 'dec_sanepar',
    description: 'Sanepar',
    kind: 'expense',
    amount: 200.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
  },
  {
    key: 'dec_copel',
    description: 'Copel',
    kind: 'expense',
    amount: 590.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
  },
  {
    key: 'dec_moto',
    description: 'Moto',
    kind: 'expense',
    amount: 1112.73,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'transporte',
    installment: {
      seriesId: 'ser_easy_moto',
      current: 9,
      total: 48,
    },
  },
  {
    key: 'dec_consorcio',
    description: 'Consórcio',
    kind: 'expense',
    amount: 890.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'transporte',
  },
  {
    key: 'dec_racao_thor',
    description: 'Ração Thor',
    kind: 'expense',
    amount: 110.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'outros',
  },
  {
    key: 'dec_imposto_renda',
    description: 'Imposto de Renda',
    kind: 'expense',
    amount: 687.0,
    date: '2026-12-04',
    paid: false,
    recurrenceMode: 'installment',
    categoryHint: 'outros',
    notes: 'Aguardar + · Prorrogou devido calamidade pública',
    installment: {
      seriesId: 'ser_easy_ir',
      current: 6,
      total: 8,
      futureNotes: 'Prorrogou devido calamidade pública',
    },
  },
  {
    key: 'dec_prestacao_casa',
    description: 'Prestação Casa',
    kind: 'expense',
    amount: 1120.5,
    date: '2026-12-10',
    paid: false,
    recurrenceMode: 'fixed',
    categoryHint: 'moradia',
    notes: 'Aguardar + · RENEGOCIADO PARA MARÇO 27',
  },
];

const HINT_TO_DEFAULT_ID: Record<EasyCategoryHint, string> = {
  moradia: 'cat-moradia',
  transporte: 'cat-transporte',
  assinaturas: 'cat-assinaturas',
  casa: 'cat-casa',
  outros: 'cat-outros',
  salario: 'cat-salario',
  extras: 'cat-freelance',
};

const HINT_KEYWORDS: Record<EasyCategoryHint, RegExp> = {
  moradia: /moradia|casa|água|energia|luz|aluguel/i,
  transporte: /transporte|veículo|carro|moto|consórcio/i,
  assinaturas: /assinatura|internet|telefone|tv|fibra/i,
  casa: /casa|eletrônic|tablet|tecnologia/i,
  outros: /outros|empréstimo|imposto|pet|compra/i,
  salario: /salário|salario/i,
  extras: /vr|benefício|extra|vale|freelance|salário/i,
};

function resolveCategoryId(
  hint: EasyCategoryHint,
  kind: 'expense' | 'income',
  categories: Category[],
): string {
  const usable = categories.filter(
    (c) => c.kind === kind && c.id !== INVOICE_CATEGORY_ID,
  );
  if (usable.length === 0) {
    return kind === 'income' ? 'cat-salario' : 'cat-outros';
  }

  const preferredId = HINT_TO_DEFAULT_ID[hint];
  const byId = usable.find((c) => c.id === preferredId);
  if (byId) return byId.id;

  const byName = usable.find((c) => HINT_KEYWORDS[hint].test(c.name));
  if (byName) return byName.id;

  const fallbackOutros =
    kind === 'expense'
      ? usable.find((c) => /outros/i.test(c.name))
      : usable.find((c) => /salário|salario/i.test(c.name));
  return (fallbackOutros ?? usable[0]).id;
}

export interface BuildEasyTransactionsOptions {
  accountId: string;
  categories: Category[];
  includeNovember: boolean;
  includeFutureInstallments: boolean;
}

export function buildEasySpreadsheetTransactions(
  options: BuildEasyTransactionsOptions,
): Transaction[] {
  const { accountId, categories, includeNovember, includeFutureInstallments } = options;
  const result: Transaction[] = [];

  for (const item of RAW_EASY_ITEMS) {
    const isNovember = item.date.startsWith('2026-11');
    if (isNovember && !includeNovember) continue;

    const categoryId = resolveCategoryId(item.categoryHint, item.kind, categories);

    if (!item.installment) {
      result.push({
        id: `tx_easy_${item.key}`,
        kind: item.kind,
        description: item.description,
        amount: roundCents(item.amount),
        date: item.date,
        categoryId,
        accountId,
        paid: item.paid,
        paidAt: item.paid ? item.date : undefined,
        recurrenceMode: item.recurrenceMode,
        notes: item.notes,
      });
      continue;
    }

    const { seriesId, current, total, futureNotes } = item.installment;
    const baseMonth = item.date.slice(0, 7);
    const dayOfMonth = Number(item.date.slice(8, 10));

    // Current installment from spreadsheet
    result.push({
      id: `tx_easy_${item.key}_p${String(current).padStart(2, '0')}`,
      kind: item.kind,
      description: item.description,
      amount: roundCents(item.amount),
      date: item.date,
      categoryId,
      accountId,
      paid: item.paid,
      paidAt: item.paid ? item.date : undefined,
      recurrenceMode: 'installment',
      seriesId,
      installmentNumber: current,
      installmentTotal: total,
      notes: item.notes,
    });

    // Future installments (current + 1 .. total)
    if (includeFutureInstallments) {
      for (let num = current + 1; num <= total; num++) {
        const offset = num - current;
        const targetMonth = addMonthsToMonthKey(baseMonth, offset);
        const targetDate = buildClampedDate(targetMonth, dayOfMonth);

        result.push({
          id: `tx_easy_${item.key}_p${String(num).padStart(2, '0')}`,
          kind: item.kind,
          description: item.description,
          amount: roundCents(item.amount),
          date: targetDate,
          categoryId,
          accountId,
          paid: false,
          recurrenceMode: 'installment',
          seriesId,
          installmentNumber: num,
          installmentTotal: total,
          notes: futureNotes,
        });
      }
    }
  }

  return result;
}

export function getEasyInstallmentPlans(): EasyInstallmentPlanSummary[] {
  const plans: EasyInstallmentPlanSummary[] = [];

  for (const item of RAW_EASY_ITEMS) {
    if (!item.installment) continue;
    const { seriesId, current, total } = item.installment;
    const futureCount = Math.max(0, total - current);
    if (futureCount <= 0) continue;
    const baseMonth = item.date.slice(0, 7);

    plans.push({
      id: seriesId,
      description: item.description,
      amount: roundCents(item.amount),
      currentInstallment: current,
      totalInstallments: total,
      futureCount,
      firstFutureMonth: addMonthsToMonthKey(baseMonth, 1),
      lastFutureMonth: addMonthsToMonthKey(baseMonth, futureCount),
      futureTotal: roundCents(item.amount * futureCount),
    });
  }

  return plans;
}

export function getEasySpreadsheetCounts() {
  let novemberCount = 0;
  let decemberCount = 0;
  let futureInstallmentsCount = 0;

  for (const item of RAW_EASY_ITEMS) {
    if (item.date.startsWith('2026-11')) {
      novemberCount += 1;
    } else {
      decemberCount += 1;
    }
    if (item.installment) {
      futureInstallmentsCount += Math.max(0, item.installment.total - item.installment.current);
    }
  }

  return {
    novemberCount,
    decemberCount,
    directCount: novemberCount + decemberCount,
    futureInstallmentsCount,
    totalCount: novemberCount + decemberCount + futureInstallmentsCount,
  };
}

export function getAllEasyTransactionIds(): string[] {
  const ids: string[] = [];
  for (const item of RAW_EASY_ITEMS) {
    if (!item.installment) {
      ids.push(`tx_easy_${item.key}`);
    } else {
      for (let num = item.installment.current; num <= item.installment.total; num++) {
        ids.push(`tx_easy_${item.key}_p${String(num).padStart(2, '0')}`);
      }
    }
  }
  return ids;
}
