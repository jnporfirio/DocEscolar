
import React, { useState } from 'react';
import { MonitorDown, Smartphone, WifiOff, X } from 'lucide-react';
import { InstallPlatform, usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface PWAInstallButtonProps {
  variant?: 'light' | 'dark';
}

function getButtonLabel(platform: InstallPlatform): string {
  switch (platform) {
    case 'windows':
      return 'Instalar no Windows';
    case 'android':
      return 'Instalar no Android';
    case 'ios':
      return 'Instalar no iOS';
    case 'macos':
      return 'Instalar no Mac';
    case 'linux':
      return 'Instalar no Linux';
    default:
      return 'Instalar aplicativo';
  }
}

function getGuideTitle(platform: InstallPlatform): string {
  switch (platform) {
    case 'windows':
      return 'Instalar como aplicativo no Windows';
    case 'android':
      return 'Instalar no Android';
    case 'ios':
      return 'Instalar no iPhone ou iPad';
    case 'macos':
      return 'Instalar como aplicativo no Mac';
    case 'linux':
      return 'Instalar como aplicativo no Linux';
    default:
      return 'Instalar como aplicativo';
  }
}

const PWAInstallButtonComponent: React.FC<PWAInstallButtonProps> = ({ variant = 'dark' }) => {
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Bug 6: dentro do .exe (Tauri) o aplicativo JÁ é um executável — não
  // faz sentido mostrar "Instalar no Windows". No navegador, o botão
  // continua normal.
  const isTauri =
    typeof window !== 'undefined' &&
    !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;

  if (isInstalled || isTauri) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  const buttonClass =
    variant === 'dark'
      ? 'w-full flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm font-medium text-slate-100 hover:bg-slate-700 cursor-pointer whitespace-nowrap'
      : 'w-full flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap';

  const isMobile = platform === 'android' || platform === 'ios';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        {isMobile ? (
          <Smartphone
            className={`w-4 h-4 shrink-0 ${variant === 'dark' ? 'text-sky-400' : 'text-blue-700'}`}
          />
        ) : (
          <MonitorDown
            className={`w-4 h-4 shrink-0 ${variant === 'dark' ? 'text-sky-400' : 'text-blue-700'}`}
          />
        )}
        <span>{getButtonLabel(platform)}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl text-slate-900">
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-guide-title" className="text-lg font-semibold text-slate-900">
                {getGuideTitle(platform)}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                aria-label="Fechar instruções"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {platform === 'ios' ? (
              <ol className="mt-4 space-y-2.5 text-sm text-slate-700 leading-relaxed list-decimal list-inside">
                <li>
                  Toque no botão <strong>Compartilhar</strong> na barra do Safari.
                </li>
                <li>
                  Role para baixo e escolha <strong>Adicionar à Tela de Início</strong>.
                </li>
                <li>
                  Confirme tocando em <strong>Adicionar</strong>.
                </li>
              </ol>
            ) : platform === 'android' ? (
              <div className="mt-4 space-y-3 text-sm text-slate-700 leading-relaxed">
                <p>
                  O <strong>DocEscolar</strong> funciona offline no celular ou tablet Android com
                  ícone próprio na tela inicial:
                </p>
                <ol className="space-y-2 list-decimal list-inside">
                  <li>
                    Abra este endereço no <strong>Google Chrome</strong> ou{' '}
                    <strong>Microsoft Edge</strong>.
                  </li>
                  <li>
                    Toque no menu <strong>⋮</strong> (três pontinhos no canto superior direito).
                  </li>
                  <li>
                    Toque em <strong>Instalar aplicativo</strong> ou{' '}
                    <strong>Adicionar à tela inicial</strong> e confirme.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-slate-700 leading-relaxed">
                <p>
                  O <strong>DocEscolar</strong> funciona offline e pode ser instalado como um
                  aplicativo com atalho e janela própria:
                </p>
                <ol className="space-y-2 list-decimal list-inside">
                  <li>
                    Abra este endereço no <strong>Google Chrome</strong> ou{' '}
                    <strong>Microsoft Edge</strong>.
                  </li>
                  <li>
                    Clique no ícone <strong>Instalar aplicativo</strong> na barra de endereços (ou
                    menu <strong>⋮ → Salvar e compartilhar → Instalar página como app</strong>).
                  </li>
                  <li>
                    Confirme em <strong>Instalar</strong>.
                  </li>
                </ol>
                <p className="text-xs text-slate-500 pt-1">
                  Os dados de 2027 a 2040 ficam salvos localmente neste dispositivo. Use{' '}
                  <strong>Exportar e Backup</strong> para gerar planilhas Excel ou cópias de
                  segurança.
                </p>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const PWAInstallButton = React.memo(PWAInstallButtonComponent);

export const OfflineIndicator: React.FC = React.memo(() => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm no-print"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-700 shrink-0" />
      <span>Modo offline — seus registros continuam salvos neste dispositivo.</span>
    </div>
  );
});

