import { persistence } from '../store/store';

const KEY = 'duna-recarregou-em';

/** Grava o que estiver pendente e recarrega a página. */
export function saveAndReload(): void {
  void persistence
    .flush()
    .catch(() => undefined)
    .finally(() => window.location.reload());
}

/**
 * Faltou um pedaço do app (houve atualização e os arquivos da versão antiga já
 * não existem): recarrega uma vez para pegar a versão nova. Devolve false se
 * já recarregou há pouco (aí o erro aparece normalmente).
 */
export function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // sem sessionStorage: recarrega mesmo assim
  }
  saveAndReload();
  return true;
}

export const isChunkError = (e: unknown) =>
  e instanceof Error && /dynamically imported module|Importing a module script failed|Unable to preload|error loading dynamically imported/i.test(e.message);
