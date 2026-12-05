import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CreditCard as CreditCardIcon,
  Landmark,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Plus,
  ReceiptText,
  Sun,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import type { ThemeMode } from '../hooks/useTheme';
import type { NavTab, SmartAlert } from '../types/finance';
import { formatBRL, formatMonthLong } from '../utils/format';
import { HellenicBackdrop, HellenicMeanderBorder } from './HellenicBackdrop';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'expenses', label: 'Despesas e Conciliação', icon: ReceiptText },
  { id: 'cards', label: 'Cartões de Crédito', icon: CreditCardIcon },
  { id: 'accounts', label: 'Contas Correntes', icon: Landmark },
  { id: 'categories', label: 'Categorias', icon: Tags },
  { id: 'reports', label: 'Relatórios', icon: BarChart3 },
];

interface LayoutProps {
  activeTab: NavTab;
  monthKey: string;
  isCurrentMonth: boolean;
  referenceDateLabel: string;
  alerts: SmartAlert[];
  alertLeadDays: number;
  dismissedAlertsCount: number;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSelectTab: (tab: NavTab) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  onOpenNewLaunch: () => void;
  onAlertAction: (alert: SmartAlert) => void;
  onDismissAlert: (alertId: string) => void;
  onChangeLeadDays: (days: number) => void;
  onRestoreAlerts: () => void;
  userEmail?: string | null;
  isCloudMode: boolean;
  onSignInGoogle: () => void;
  onSignOut: () => void;
  onClearAllData: () => void;
  children: React.ReactNode;
}

export function Layout({
  activeTab,
  monthKey,
  isCurrentMonth,
  referenceDateLabel,
  alerts,
  alertLeadDays,
  dismissedAlertsCount,
  theme,
  onToggleTheme,
  onSelectTab,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  onOpenNewLaunch,
  onAlertAction,
  onDismissAlert,
  onChangeLeadDays,
  onRestoreAlerts,
  userEmail,
  isCloudMode,
  onSignInGoogle,
  onSignOut,
  onClearAllData,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    }
    if (alertsOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [alertsOpen]);

  const renderSidebarFooter = (isMobile = false) => (
    <div className="border-t border-slate-200 dark:border-slate-800/90 px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
      {/* PWA Install Action */}
      <PWAInstallButton
        variant="sidebar"
        onActionComplete={isMobile ? () => setMobileMenuOpen(false) : undefined}
      />

      {/* Theme Toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Alternar para tema claro' : 'Alternar para tema escuro'}
        className="flex w-full items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
      >
        <span className="inline-flex items-center gap-2">
          {theme === 'dark' ? (
            <Moon className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
          )}
          <span>{theme === 'dark' ? 'Tema escuro' : 'Tema claro'}</span>
        </span>
        <span className="text-[11px] text-slate-400 dark:text-slate-500">Trocar</span>
      </button>

      {/* Firebase / Account Status */}
      {isCloudMode ? (
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Sincronizado no Firebase</span>
          </div>
          {userEmail && (
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400" title={userEmail}>
              {userEmail}
            </p>
          )}
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileMenuOpen(false);
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sair da conta
          </button>
        </div>
      ) : (
        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Modo local (apenas este dispositivo)
          </p>
          <button
            type="button"
            onClick={() => {
              if (isMobile) setMobileMenuOpen(false);
              onSignInGoogle();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            Entrar com Google (Firebase)
          </button>
        </div>
      )}

      <div className="border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
        <button
          type="button"
          onClick={() => {
            if (isMobile) setMobileMenuOpen(false);
            setConfirmClearOpen(true);
          }}
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Zerar todos os dados
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-slate-100 flex">
      <HellenicBackdrop intensity="workspace" />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 lg:z-20 border-r border-slate-200/80 dark:border-amber-500/15 bg-white/86 dark:bg-[#0B101D]/84 backdrop-blur-xl">
        <HellenicMeanderBorder />
        <div className="flex h-16 items-center px-6 border-b border-slate-200/80 dark:border-slate-800/80">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('overview');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap"
          >
            <img
              src="/assets/aistudio/1796257244297_2_76d87dcd.jpg"
              alt="PLOÚTOS"
              className="h-9 w-9 rounded-lg object-cover border border-amber-500/40 shadow-sm shrink-0"
            />
            <span className="font-display text-base font-bold tracking-[0.12em] text-slate-900 dark:text-amber-50">
              PLOÚTOS
            </span>
          </a>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Navegação principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-50 dark:bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/70 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {renderSidebarFooter(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/65 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 bg-white/94 dark:bg-[#0B101D]/94 backdrop-blur-xl border-r border-slate-200 dark:border-amber-500/15 shadow-2xl flex flex-col pt-[env(safe-area-inset-top)]">
            <HellenicMeanderBorder />
            <div className="flex h-14 shrink-0 items-center justify-between px-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/1796257244297_2_76d87dcd.jpg"
                  alt="PLOÚTOS"
                  className="h-8 w-8 rounded-lg object-cover border border-amber-500/40 shadow-sm shrink-0"
                />
                <span className="font-display text-base font-bold tracking-[0.12em] text-slate-900 dark:text-amber-50">
                  PLOÚTOS
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu de navegação"
                className="rounded-lg p-1.5 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Navegação mobile">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'bg-emerald-50 dark:bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            {renderSidebarFooter(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="relative z-10 flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, functional Alerts + 1 Primary CTA on right */}
        <header className="sticky top-0 z-30 flex min-h-14 sm:min-h-16 pt-[env(safe-area-inset-top)] items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/80 dark:border-amber-500/15 bg-white/82 dark:bg-[#0B101D]/80 px-3 sm:px-8 backdrop-blur-xl">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline font-display tracking-[0.08em] text-amber-700/90 dark:text-amber-400/90">PLOÚTOS</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-50 truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Install App CTA (Android / iOS / Tablet) */}
            <PWAInstallButton variant="header" />

            {/* Smart Due-Date Alerts Bell */}
            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-expanded={alertsOpen}
                aria-label={`Abrir notificações de vencimentos (${alerts.length} alertas)`}
                className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Bell className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
                <span className="hidden sm:inline">Alertas</span>
                {alerts.length > 0 && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                    ({alerts.length})
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] shadow-2xl z-40"
                  role="region"
                  aria-label="Central de notificações de vencimentos"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-4 py-3">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Notificações de Vencimentos
                    </span>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <label htmlFor="lead-days-select">Avisar</label>
                      <select
                        id="lead-days-select"
                        value={alertLeadDays}
                        onChange={(e) => onChangeLeadDays(Number(e.target.value))}
                        className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-1.5 py-0.5 text-xs text-slate-800 dark:text-slate-200"
                      >
                        <option value={3}>3 dias antes</option>
                        <option value={5}>5 dias antes</option>
                        <option value={7}>7 dias antes</option>
                        <option value={15}>15 dias antes</option>
                      </select>
                    </div>
                  </div>

                  {alerts.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Nenhum vencimento crítico nos próximos {alertLeadDays} dias.
                    </div>
                  ) : (
                    <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                      {alerts.map((alert) => (
                        <li key={alert.id} className="px-4 py-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                <span
                                  className={
                                    alert.severity === 'overdue'
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : alert.severity === 'warning'
                                        ? 'text-amber-600 dark:text-amber-400'
                                        : 'text-emerald-600 dark:text-emerald-400'
                                  }
                                >
                                  {alert.severity === 'overdue'
                                    ? 'Vencido'
                                    : alert.severity === 'today'
                                      ? 'Hoje'
                                      : alert.severity === 'warning'
                                        ? 'Atenção'
                                        : 'Em breve'}
                                </span>
                                {' · '}
                                {alert.title}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {alert.detail}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDismissAlert(alert.id)}
                              aria-label={`Dispensar notificação ${alert.title}`}
                              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            {alert.amount !== undefined ? (
                              <span className="font-mono text-xs font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                                {formatBRL(alert.amount)}
                              </span>
                            ) : (
                              <span />
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onAlertAction(alert);
                                setAlertsOpen(false);
                              }}
                              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                            >
                              {alert.actionType === 'pay_transaction'
                                ? 'Pagar agora'
                                : alert.actionType === 'pay_invoice'
                                  ? 'Pagar fatura'
                                  : 'Abrir detalhes'}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                  {dismissedAlertsCount > 0 && (
                    <div className="border-t border-slate-200 dark:border-slate-800 px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={onRestoreAlerts}
                        className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                      >
                        Restaurar {dismissedAlertsCount} alertas dispensados
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Single Primary CTA */}
            <button
              type="button"
              onClick={onOpenNewLaunch}
              aria-label="Novo Lançamento"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Lançar</span>
              <span className="hidden sm:inline">Novo Lançamento</span>
            </button>
          </div>
        </header>

        {/* Workspace Toolbar: Month Navigator */}
        <main className="hellenic-workspace flex-1 px-4 py-6 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-8 max-w-[1280px] w-full mx-auto">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200/90 dark:border-amber-500/20 bg-white/88 dark:bg-[#111827]/84 backdrop-blur-md p-1">
              <button
                type="button"
                onClick={onPrevMonth}
                aria-label="Mês anterior"
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                className="min-w-[154px] text-center text-sm font-semibold text-slate-900 dark:text-slate-100 px-2"
                data-testid="active-month-label"
              >
                {formatMonthLong(monthKey)}
              </span>
              <button
                type="button"
                onClick={onNextMonth}
                aria-label="Próximo mês"
                className="rounded-lg p-1.5 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {isCurrentMonth ? (
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Mês atual · Referência {referenceDateLabel}
              </span>
            ) : (
              <button
                type="button"
                onClick={onCurrentMonth}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline transition-colors whitespace-nowrap"
              >
                Voltar para mês atual
              </button>
            )}
          </div>

          {children}
        </main>
      </div>

      {/* Confirm clear all data modal */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-data-title"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 shadow-2xl">
            <h3 id="clear-data-title" className="text-base font-semibold text-slate-900 dark:text-white">
              Zerar todos os dados?
            </h3>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Esta ação apaga todos os lançamentos, compras no cartão, cartões e contas extras, deixando apenas uma conta principal com saldo inicial em{' '}
              <strong className="font-mono text-slate-900 dark:text-slate-200">R$ 0,00</strong>.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAllData();
                  setConfirmClearOpen(false);
                }}
                className="rounded-lg bg-rose-600 hover:bg-rose-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
              >
                Confirmar e zerar tudo
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
