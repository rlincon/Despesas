import { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  CreditCard as CreditCardIcon,
  Landmark,
  LayoutDashboard,
  Menu,
  Plus,
  ReceiptText,
  RotateCcw,
  X,
} from 'lucide-react';
import type { NavTab, SmartAlert } from '../types/finance';
import { formatBRL, formatMonthLong } from '../utils/format';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'expenses', label: 'Despesas e Conciliação', icon: ReceiptText },
  { id: 'cards', label: 'Cartões de Crédito', icon: CreditCardIcon },
  { id: 'accounts', label: 'Contas Correntes', icon: Landmark },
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
  onSelectTab: (tab: NavTab) => void;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onCurrentMonth: () => void;
  onOpenNewLaunch: () => void;
  onAlertAction: (alert: SmartAlert) => void;
  onDismissAlert: (alertId: string) => void;
  onChangeLeadDays: (days: number) => void;
  onRestoreAlerts: () => void;
  onResetDemo: () => void;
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
  onSelectTab,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  onOpenNewLaunch,
  onAlertAction,
  onDismissAlert,
  onChangeLeadDays,
  onRestoreAlerts,
  onResetDemo,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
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

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center px-6 border-b border-slate-200">
          <a
            href="#overview"
            onClick={(e) => {
              e.preventDefault();
              onSelectTab('overview');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap"
          >
            ClaraFluxo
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
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 px-4 py-4">
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restaurar dados de exemplo
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-64 bg-white shadow-xl flex flex-col">
            <div className="flex h-14 items-center justify-between px-5 border-b border-slate-200">
              <span className="text-base font-bold tracking-tight text-slate-900">ClaraFluxo</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu de navegação"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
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
                      isActive ? 'bg-teal-50 text-teal-800' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 px-4 py-4">
              <button
                type="button"
                onClick={() => {
                  onResetDemo();
                  setMobileMenuOpen(false);
                }}
                className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restaurar dados de exemplo
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, functional Alerts + 1 Primary CTA on right */}
        <header className="sticky top-0 z-30 flex h-14 sm:h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 sm:px-8 backdrop-blur-xs">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu de navegação"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400">ClaraFluxo</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{activeNav.label}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Smart Due-Date Alerts Bell */}
            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-expanded={alertsOpen}
                aria-label={`Abrir notificações de vencimentos (${alerts.length} alertas)`}
                className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Bell className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <span className="hidden sm:inline">Alertas</span>
                {alerts.length > 0 && (
                  <span className="font-mono text-xs font-semibold tabular-nums text-amber-700">
                    ({alerts.length})
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white shadow-xl z-40"
                  role="region"
                  aria-label="Central de notificações de vencimentos"
                >
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <span className="text-xs font-semibold text-slate-900">
                      Notificações de Vencimentos
                    </span>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <label htmlFor="lead-days-select">Avisar</label>
                      <select
                        id="lead-days-select"
                        value={alertLeadDays}
                        onChange={(e) => onChangeLeadDays(Number(e.target.value))}
                        className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs text-slate-800"
                      >
                        <option value={3}>3 dias antes</option>
                        <option value={5}>5 dias antes</option>
                        <option value={7}>7 dias antes</option>
                        <option value={15}>15 dias antes</option>
                      </select>
                    </div>
                  </div>

                  {alerts.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                      Nenhum vencimento crítico nos próximos {alertLeadDays} dias.
                    </div>
                  ) : (
                    <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                      {alerts.map((alert) => (
                        <li key={alert.id} className="px-4 py-3 space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                <span
                                  className={
                                    alert.severity === 'overdue'
                                      ? 'text-red-600'
                                      : alert.severity === 'warning'
                                        ? 'text-amber-700'
                                        : 'text-teal-700'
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
                              <p className="text-[11px] text-slate-500 mt-0.5">{alert.detail}</p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDismissAlert(alert.id)}
                              aria-label={`Dispensar notificação ${alert.title}`}
                              className="p-0.5 text-slate-400 hover:text-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            {alert.amount !== undefined ? (
                              <span className="font-mono text-xs font-semibold tabular-nums text-slate-800">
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
                              className="text-xs font-semibold text-teal-700 hover:underline"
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
                    <div className="border-t border-slate-200 px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={onRestoreAlerts}
                        className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="sm:hidden">Lançar</span>
              <span className="hidden sm:inline">Novo Lançamento</span>
            </button>
          </div>
        </header>

        {/* Workspace Toolbar: Month Navigator */}
        <main className="flex-1 px-4 py-6 sm:px-8 max-w-[1280px] w-full mx-auto">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={onPrevMonth}
                aria-label="Mês anterior"
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span
                className="min-w-[150px] text-center text-sm font-semibold text-slate-900 px-2"
                data-testid="active-month-label"
              >
                {formatMonthLong(monthKey)}
              </span>
              <button
                type="button"
                onClick={onNextMonth}
                aria-label="Próximo mês"
                className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {isCurrentMonth ? (
              <span className="text-xs text-slate-500 whitespace-nowrap">
                Mês atual · Referência {referenceDateLabel}
              </span>
            ) : (
              <button
                type="button"
                onClick={onCurrentMonth}
                className="text-xs font-medium text-teal-700 hover:underline transition-colors whitespace-nowrap"
              >
                Voltar para mês atual
              </button>
            )}
          </div>

          {children}
        </main>
      </div>
    </div>
  );
}
