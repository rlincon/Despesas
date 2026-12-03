import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'signin';
  onActionComplete?: () => void;
}

export function PWAInstallButton({
  variant = 'sidebar',
  onActionComplete,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (!guideOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGuideOpen(false);
        onActionComplete?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [guideOpen, onActionComplete]);

  // Already running as an installed standalone app
  if (isInstalled) {
    return null;
  }

  function closeGuide() {
    setGuideOpen(false);
    onActionComplete?.();
  }

  async function handleClick() {
    if (isInstallable) {
      await install();
      onActionComplete?.();
      return;
    }
    setGuideOpen(true);
  }

  const buttonLabel = isInstallable
    ? 'Instalar App'
    : isIOS
      ? 'Instalar no iPhone / iPad'
      : 'Instalar App';

  const modal =
    guideOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/75 sm:p-4 backdrop-blur-xs overscroll-contain"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeGuide();
            }}
          >
            <div className="flex flex-col w-full sm:max-w-md max-h-[92dvh] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl overflow-hidden">
              <div className="shrink-0 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
                <div className="flex items-center gap-3">
                  <img
                    src="/assets/aistudio/1796257244297_2_76d87dcd.jpg"
                    alt="PLOÚTOS"
                    className="h-10 w-10 rounded-xl object-cover border border-amber-500/40 shadow-sm shrink-0"
                  />
                  <div>
                    <h3
                      id="pwa-install-guide-title"
                      className="text-sm font-semibold text-slate-900 dark:text-white"
                    >
                      Instalar PLOÚTOS no dispositivo
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Funciona em tela cheia como um app nativo
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeGuide}
                  aria-label="Fechar instruções de instalação"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-4">
              {/* iOS / iPadOS Section (prioritized on iOS, also shown as reference) */}
              <div
                className={`rounded-xl border p-4 space-y-2.5 ${
                  isIOS
                    ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  iPhone e iPad (iOS / Safari)
                </p>
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      1.
                    </span>
                    <span>
                      Abra este endereço no <strong>Safari</strong> (ou toque em{' '}
                      <Share
                        className="inline h-3.5 w-3.5 mx-0.5 text-emerald-600 dark:text-emerald-400 align-text-bottom"
                        aria-hidden="true"
                      />{' '}
                      <strong>Compartilhar</strong> na barra inferior/superior).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      2.
                    </span>
                    <span>
                      Role para baixo e toque em{' '}
                      <PlusSquare
                        className="inline h-3.5 w-3.5 mx-0.5 text-emerald-600 dark:text-emerald-400 align-text-bottom"
                        aria-hidden="true"
                      />{' '}
                      <strong>Adicionar à Tela de Início</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      3.
                    </span>
                    <span>
                      Confirme tocando em <strong>Adicionar</strong> no canto superior direito.
                    </span>
                  </li>
                </ol>
              </div>

              {/* Android / Tablet / Desktop Chrome Section */}
              <div
                className={`rounded-xl border p-4 space-y-2.5 ${
                  !isIOS || isAndroid
                    ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-500/10'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Android (Celular e Tablet) · Chrome / Edge
                </p>
                <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      1.
                    </span>
                    <span>
                      Toque no menu{' '}
                      <MoreVertical
                        className="inline h-3.5 w-3.5 mx-0.5 text-emerald-600 dark:text-emerald-400 align-text-bottom"
                        aria-hidden="true"
                      />{' '}
                      no canto superior direito do Chrome.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                      2.
                    </span>
                    <span>
                      Toque em <strong>Instalar aplicativo</strong> ou{' '}
                      <strong>Adicionar à tela inicial</strong> e confirme.
                    </span>
                  </li>
                </ol>
              </div>

            </div>

            <div className="shrink-0 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={closeGuide}
                className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          aria-label="Instalar aplicativo PLOÚTOS no dispositivo"
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/12 px-2.5 sm:px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden md:inline">{buttonLabel}</span>
          <span className="md:hidden">Instalar</span>
        </button>
      ) : variant === 'signin' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors"
        >
          <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{buttonLabel} (Android ou iOS)</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="flex w-full items-center justify-between rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Instalar no celular / tablet
          </span>
          <Download className="h-3.5 w-3.5 shrink-0 opacity-80" aria-hidden="true" />
        </button>
      )}
      {modal}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
      Modo offline — usando dados em cache
    </div>
  );
}
