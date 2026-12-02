import type { AppState, BankAccount, Category } from '../types/finance';

export function createDefaultCategories(): Category[] {
  return [
    { id: 'cat-moradia', name: 'Moradia', color: '#0F766E', budget: 0, kind: 'expense' },
    { id: 'cat-alimentacao', name: 'Alimentação', color: '#D97706', budget: 0, kind: 'expense' },
    { id: 'cat-transporte', name: 'Transporte', color: '#0284C7', budget: 0, kind: 'expense' },
    { id: 'cat-saude', name: 'Saúde', color: '#E11D48', budget: 0, kind: 'expense' },
    { id: 'cat-educacao', name: 'Educação', color: '#4F46E5', budget: 0, kind: 'expense' },
    { id: 'cat-lazer', name: 'Lazer e Viagens', color: '#9333EA', budget: 0, kind: 'expense' },
    { id: 'cat-assinaturas', name: 'Assinaturas', color: '#0891B2', budget: 0, kind: 'expense' },
    { id: 'cat-casa', name: 'Casa e Eletrônicos', color: '#B45309', budget: 0, kind: 'expense' },
    { id: 'cat-fatura', name: 'Fatura de Cartão', color: '#475569', budget: 0, kind: 'expense' },
    { id: 'cat-outros', name: 'Outros', color: '#64748B', budget: 0, kind: 'expense' },
    { id: 'cat-salario', name: 'Salário', color: '#16A34A', budget: 0, kind: 'income' },
    { id: 'cat-freelance', name: 'Receitas Extras', color: '#059669', budget: 0, kind: 'income' },
  ];
}

export function createDefaultZeroedAccount(): BankAccount {
  return {
    id: 'acc-principal',
    name: 'Conta Principal',
    institution: 'Banco',
    initialBalance: 0,
    color: '#0F766E',
  };
}

export function createZeroedState(): AppState {
  return {
    categories: createDefaultCategories(),
    accounts: [createDefaultZeroedAccount()],
    cards: [],
    transactions: [],
    cardPurchases: [],
    paidInvoices: [],
    alertSettings: {
      leadDays: 5,
      dismissedIds: [],
    },
  };
}
