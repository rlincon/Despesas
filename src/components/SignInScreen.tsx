import { Cloud, CreditCard, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';

interface SignInScreenProps {
  loading: boolean;
  authError: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSignInGoogle: () => void;
  onContinueLocal: () => void;
}

export function SignInScreen({
  loading,
  authError,
  theme,
  onToggleTheme,
  onSignInGoogle,
  onContinueLocal,
}: SignInScreenProps) {
  return (
    <div className="relative min-h-screen bg-[#F4F7FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-10">
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
        className="absolute right-5 top-5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            Tema claro
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            Tema escuro
          </>
        )}
      </button>

      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-8 space-y-6 fintech-hero-surface">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 dark:bg-emerald-500/15 border border-emerald-500/30 text-white dark:text-emerald-400">
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                <path d="M4 16l5-5 4 4 7-8" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M16 7h4v4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
              ClaraFluxo
            </span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Suas finanças sincronizadas em qualquer dispositivo
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Entre com sua conta Google para salvar suas despesas, parcelas, cartões e contas correntes no Firebase e acessar do celular ou computador.
          </p>
        </div>

        <ul className="space-y-3 border-y border-slate-200/80 dark:border-slate-800 py-5 text-xs text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-2.5">
            <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Sincronização automática em tempo real via Firebase Firestore</span>
          </li>
          <li className="flex items-start gap-2.5">
            <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Começa 100% zerado para você lançar seus valores reais desde o primeiro dia</span>
          </li>
          <li className="flex items-start gap-2.5">
            <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Controle separado de cartões com conciliação direta na conta corrente</span>
          </li>
          <li className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>Dados isolados exclusivamente na sua conta autenticada</span>
          </li>
        </ul>

        {authError && (
          <p
            className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
            role="alert"
          >
            {authError}
          </p>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={onSignInGoogle}
            className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60 transition-colors"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.69 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.78 4.1 14.68 3.2 12.17 3.2 7.21 3.2 3.2 7.21 3.2 12.5s4.01 9.3 8.97 9.3c5.18 0 8.62-3.64 8.62-8.77 0-.59-.06-1.04-.14-1.93z"
              />
            </svg>
            {loading ? 'Conectando...' : 'Entrar com Google'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onContinueLocal}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 px-4 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Usar apenas neste dispositivo (sem sincronizar)
          </button>
        </div>
      </div>
    </div>
  );
}
