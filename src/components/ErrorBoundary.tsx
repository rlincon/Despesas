import { Component, type ErrorInfo, type ReactNode } from 'react';
import { FIREBASE_DATABASE_ID, FIREBASE_PROJECT_ID } from '../firebase';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
    isQuotaError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    const raw = error?.message || 'Erro inesperado na aplicação.';
    const isQuotaError = raw.includes('Quota exceeded');
    return {
      hasError: true,
      message: raw,
      isQuotaError,
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIREBASE_DATABASE_ID}/data?openUpgradeDialog=true`;

    return (
      <div className="min-h-screen bg-[#F4F7FA] dark:bg-[#090D16] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] p-6 space-y-4">
          <h1 className="text-base font-semibold text-slate-900 dark:text-white">
            {this.state.isQuotaError
              ? 'Limite diário do banco de dados atingido'
              : 'Não foi possível concluir a operação'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {this.state.isQuotaError
              ? 'A cota gratuita diária do Firestore foi atingida e será renovada amanhã. Você também pode acompanhar ou atualizar seu plano no console do Firebase.'
              : 'Ocorreu um erro de comunicação ou permissão com o Firebase. Recarregue a página ou tente entrar novamente.'}
          </p>
          {this.state.isQuotaError && (
            <a
              href={upgradeUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              Abrir console do Firestore
            </a>
          )}
          <div className="pt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              Recarregar aplicativo
            </button>
          </div>
        </div>
      </div>
    );
  }
}
