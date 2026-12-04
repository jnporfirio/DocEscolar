
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { readSyncMirrorRaw } from './data/initialData';
import { loadDatabaseAsync } from './data/storage';
import { exportEmergencyBackupJSON } from './utils/exportData';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorDetail: string;
  exportingBackup: boolean;
  backupFeedback: string | null;
}

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorDetail: '',
      exportingBackup: false,
      backupFeedback: null,
    };
  }

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorDetail: error instanceof Error ? error.message : String(error ?? ''),
    };
  }

  componentDidCatch(error: unknown) {
    console.error('[DocEscolar ErrorBoundary]', error);
  }

  handleRetry = () => {
    this.setState({
      hasError: false,
      errorDetail: '',
      exportingBackup: false,
      backupFeedback: null,
    });
  };

  handleEmergencyExport = async () => {
    this.setState({ exportingBackup: true, backupFeedback: null });
    try {
      const loaded = await loadDatabaseAsync();
      if (loaded.ok) {
        const { result, filename } = await exportEmergencyBackupJSON(loaded.data);
        this.setState({
          exportingBackup: false,
          backupFeedback:
            result.status === 'cancelled'
              ? 'Exportação do backup cancelada. Seus dados continuam salvos no navegador.'
              : `Backup exportado com sucesso: ${filename}`,
        });
        return;
      }

      const mirror = readSyncMirrorRaw();
      if (mirror) {
        const { result, filename } = await exportEmergencyBackupJSON(mirror.raw);
        this.setState({
          exportingBackup: false,
          backupFeedback:
            result.status === 'cancelled'
              ? 'Exportação do backup cancelada. Seus dados continuam salvos no navegador.'
              : `Backup exportado do espelho local: ${filename}`,
        });
        return;
      }

      this.setState({
        exportingBackup: false,
        backupFeedback:
          'Não foi possível ler os registros automaticamente agora. Recarregue a página e tente novamente.',
      });
    } catch {
      const mirror = readSyncMirrorRaw();
      if (mirror) {
        const { result, filename } = await exportEmergencyBackupJSON(mirror.raw);
        this.setState({
          exportingBackup: false,
          backupFeedback:
            result.status === 'cancelled'
              ? 'Exportação do backup cancelada. Seus dados continuam salvos no navegador.'
              : `Backup exportado do espelho local: ${filename}`,
        });
      } else {
        this.setState({
          exportingBackup: false,
          backupFeedback:
            'Falha ao exportar o backup de emergência. Seus dados continuam salvos no navegador.',
        });
      }
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-slate-100 text-slate-900 flex items-center justify-center p-6">
        <div
          role="alert"
          className="w-full max-w-lg rounded-xl border border-red-200 bg-white p-6 shadow-lg space-y-4"
        >
          <div className="space-y-1.5">
            <h1 className="text-lg font-semibold text-red-900">
              Ocorreu um erro ao exibir o aplicativo. Seus dados não foram apagados.
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Você pode tentar exibir a tela novamente ou baixar um backup completo (.json) dos seus
              registros agora mesmo.
            </p>
          </div>

          {this.state.errorDetail && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-600 break-words">
              {this.state.errorDetail}
            </div>
          )}

          {this.state.backupFeedback && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
              {this.state.backupFeedback}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleRetry}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              disabled={this.state.exportingBackup}
              onClick={this.handleEmergencyExport}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              {this.state.exportingBackup ? 'Exportando backup...' : 'Exportar backup agora'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

// No .exe (Tauri), o service worker do PWA fica desligado (ver
// vite.config.ts). Mas um .exe velho pode já ter registrado um
// service worker no WebView2 do Windows — e ele continuaria
// servindo o JavaScript velho. Por isso, na primeira abertura
// dentro do Tauri, desregistramos qualquer service worker antigo
// e apagamos os caches dele. Isso NÃO apaga os dados dos alunos:
// eles ficam no IndexedDB e no espelho local, que não são tocados.
if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => regs.forEach((r) => r.unregister().catch(() => {})))
    .catch(() => {});
  if ('caches' in window) {
    caches
      .keys()
      .then((keys) => keys.forEach((k) => caches.delete(k).catch(() => {})))
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);

