import { useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  CreditCard,
  ExternalLink,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../firebase';
import type { ThemeMode } from '../hooks/useTheme';
import { HellenicBackdrop, HellenicMeanderBorder } from './HellenicBackdrop';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

interface SignInScreenProps {
  loading: boolean;
  authError: string | null;
  authErrorCode?: string | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSignInGoogle: () => void;
  onContinueLocal: () => void;
}

export function SignInScreen({
  loading,
  authError,
  authErrorCode,
  theme,
  onToggleTheme,
  onSignInGoogle,
  onContinueLocal,
}: SignInScreenProps) {
  const [copiedDomain, setCopiedDomain] = useState(false);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;

  function handleCopyDomain() {
    if (!currentHost || typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(currentHost).then(() => {
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    });
  }

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100 flex items-center justify-center px-4 py-10 overflow-hidden">
      <HellenicBackdrop intensity="hero" />

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
        className="absolute right-5 top-5 z-20 inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 dark:border-amber-500/25 bg-white/85 dark:bg-[#111827]/85 backdrop-blur-md px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors"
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

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-amber-500/25 overflow-hidden shadow-2xl fintech-hero-surface">
        <HellenicMeanderBorder />
        <div className="p-7 sm:p-8 space-y-6">
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/1796257244297_2_76d87dcd.jpg"
              alt="PLOÚTOS"
              className="h-12 w-12 rounded-xl object-cover border border-amber-500/45 shadow-md shrink-0"
            />
            <div>
              <span className="block font-display text-xl font-bold tracking-[0.14em] text-slate-900 dark:text-amber-50 leading-tight">
                PLOÚTOS
              </span>
              <span className="block text-[11px] font-medium text-amber-700 dark:text-amber-400/90">
                Prosperidade &amp; Precisão Financeira
              </span>
            </div>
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
          <div
            className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 px-3.5 py-3 text-xs text-rose-700 dark:text-rose-200 space-y-2.5"
            role="alert"
          >
            <p className="leading-relaxed">{authError}</p>
            {authErrorCode === 'auth/unauthorized-domain' && currentHost && (
              <div className="space-y-2 border-t border-rose-200/70 dark:border-rose-500/20 pt-2.5">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-950/60 border border-rose-200/80 dark:border-rose-500/20 px-2.5 py-1.5">
                  <code className="font-mono text-[11px] text-slate-900 dark:text-slate-100 truncate">
                    {currentHost}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyDomain}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/20 whitespace-nowrap shrink-0 transition-colors"
                  >
                    {copiedDomain ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copiar domínio
                      </>
                    )}
                  </button>
                </div>
                <a
                  href={firebaseAuthSettingsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-100 underline underline-offset-2 hover:opacity-85"
                >
                  Abrir Authorized domains no Firebase ({FIREBASE_PROJECT_ID})
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            )}
            {authErrorCode === 'auth/web-storage-unsupported' && (
              <ul className="space-y-1 border-t border-rose-200/70 dark:border-rose-500/20 pt-2.5 text-[11px] leading-relaxed list-disc pl-4">
                <li>Abra o link direto no <strong>Safari</strong> ou <strong>Chrome</strong> em aba normal (evite Navegação Privada e o navegador interno do WhatsApp).</li>
                <li>No iPhone: vá em <strong>Ajustes → Safari → Avançado</strong> e desative <strong>Bloquear todos os cookies</strong>.</li>
                <li>Se continuar bloqueado, desative temporariamente <strong>Impedir rastreamento entre sites</strong> em <strong>Ajustes → Safari</strong> ou configure o domínio próprio no Firebase.</li>
              </ul>
            )}
          </div>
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

          <PWAInstallButton variant="signin" />
        </div>
        </div>
      </div>

      <OfflineIndicator />
    </div>
  );
}
