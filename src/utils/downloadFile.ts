// Salvar arquivos deixando o usuário escolher ONDE salvar (Bug 7).
//
// No .exe (Tauri), abre a janelinha do Windows para escolher a pasta e o
// nome do arquivo, e escreve o arquivo lá com os plugins do Tauri
// (@tauri-apps/plugin-dialog + @tauri-apps/plugin-fs). No navegador, usa
// o download normal (o navegador manda para a pasta Downloads, porque o
// navegador não deixa o site abrir a janelinha de salvar).
//
// Se o usuário cancelar a janelinha, devolve { status: 'cancelled' } e
// NÃO mostra erro — só cancela em silêncio. Se o salvamento nativo
// falhar (ex.: pasta fora do alcance permitido, como um pen drive),
// cai para o download normal do navegador, para o usuário não ficar
// sem o arquivo, e devolve { status: 'downloaded' }.

export type SaveFileResult =
  | { status: 'saved'; path: string }
  | { status: 'cancelled' }
  | { status: 'downloaded'; filename: string };

export function isTauriApp(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__
  );
}

function downloadViaAnchor(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface SaveFileOptions {
  /** Nome sugerido do arquivo, ex.: "docescolar-backup-2026-12-04.json". */
  filename: string;
  /** Conteúdo do arquivo. */
  data: Blob | string | Uint8Array;
  /** Título da janelinha de salvar (só no .exe). */
  title?: string;
  /** Nome do filtro, ex.: "Backup DocEscolar". */
  filterName?: string;
  /** Extensões do filtro, ex.: ["json"]. */
  extensions?: string[];
}

export async function saveFile(options: SaveFileOptions): Promise<SaveFileResult> {
  const { filename, data } = options;
  const blob =
    data instanceof Blob
      ? data
      : data instanceof Uint8Array
        ? new Blob([data.buffer as ArrayBuffer], { type: 'application/octet-stream' })
        : new Blob([data], { type: 'text/plain;charset=utf-8' });

  // Navegador: não dá para abrir a janelinha de salvar; baixa normal.
  if (!isTauriApp()) {
    downloadViaAnchor(blob, filename);
    return { status: 'downloaded', filename };
  }

  // .exe (Tauri): janelinha nativa do Windows para escolher onde salvar.
  try {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({
      defaultPath: filename,
      title: options.title ?? 'Salvar arquivo',
      filters: options.extensions
        ? [{ name: options.filterName ?? 'Arquivo', extensions: options.extensions }]
        : undefined,
    });
    if (!path) {
      // Usuário fechou a janelinha sem escolher: cancela em silêncio.
      return { status: 'cancelled' };
    }

    const { writeFile, writeTextFile } = await import('@tauri-apps/plugin-fs');
    if (typeof data === 'string') {
      await writeTextFile(path, data);
    } else if (data instanceof Uint8Array) {
      await writeFile(path, data);
    } else {
      await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
    }
    return { status: 'saved', path };
  } catch (err) {
    // Plugin indisponível ou pasta fora do alcance: baixa normal para
    // o usuário não ficar sem o arquivo.
    console.warn('[DocEscolar] Salvamento nativo falhou, usando download normal:', err);
    downloadViaAnchor(blob, filename);
    return { status: 'downloaded', filename };
  }
}

/** Texto curto para mostrar ao usuário depois de salvar. */
export function saveResultMessage(result: SaveFileResult, what: string): string {
  if (result.status === 'saved') return `${what} salvo.`;
  if (result.status === 'downloaded') return `${what} baixado (pasta Downloads).`;
  return 'Salvamento cancelado.';
}
