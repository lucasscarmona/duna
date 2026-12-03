import type { DunaData, Syncable } from '../domain/types';
import { createInitialData } from '../store/initial';

/** Nome de cada coleção na tabela `registros` do Supabase. */
export type Colecao = 'perfil' | 'rotinas' | 'blocos' | 'registros_dia' | 'extrato' | 'agenda' | 'notas';

type MapKey = 'routines' | 'blocks' | 'logs' | 'ledger' | 'agenda' | 'notes';

export const MAPAS: { colecao: Colecao; key: MapKey }[] = [
  { colecao: 'rotinas', key: 'routines' },
  { colecao: 'blocos', key: 'blocks' },
  { colecao: 'registros_dia', key: 'logs' },
  { colecao: 'extrato', key: 'ledger' },
  { colecao: 'agenda', key: 'agenda' },
  { colecao: 'notas', key: 'notes' },
];

/**
 * Itens guardados na coleção `perfil`, um por linha, com prefixo no id.
 * Assim dá para criar tipos novos de dado sem mudar o banco.
 */
export const PERFIL_MAPAS: { prefix: string; key: 'rewards' | 'habits' | 'habitLogs' | 'missions' | 'focus' }[] = [
  { prefix: 'recompensa:', key: 'rewards' },
  { prefix: 'habito:', key: 'habits' },
  { prefix: 'habito-dia:', key: 'habitLogs' },
  { prefix: 'missoes:', key: 'missions' },
  { prefix: 'foco:', key: 'focus' },
];

/** Linha enviada ao servidor. */
export interface Row {
  colecao: Colecao;
  id: string;
  dados: unknown;
  atualizado_em: string;
  excluido_em: string | null;
}

/** Linha recebida do servidor. */
export interface RemoteRow {
  colecao: Colecao;
  id: string;
  dados: unknown;
  servidor_em: string;
}

/** `${colecao}/${id}` → updatedAt da última versão que o servidor já tem. */
export type SyncedMap = Record<string, string>;

export const rowKey = (colecao: Colecao, id: string) => `${colecao}/${id}`;

/** Data "zero": dados locais com ela sempre perdem para os da conta. */
export const EPOCH = '1970-01-01T00:00:00.000Z';

export function collectRows(data: DunaData): Row[] {
  const rows: Row[] = [
    { colecao: 'perfil', id: 'settings', dados: data.settings, atualizado_em: data.settings.updatedAt, excluido_em: null },
    { colecao: 'perfil', id: 'character', dados: data.character, atualizado_em: data.character.updatedAt, excluido_em: null },
  ];
  for (const { colecao, key } of MAPAS) {
    for (const rec of Object.values(data[key]) as Syncable[]) {
      rows.push({ colecao, id: rec.id, dados: rec, atualizado_em: rec.updatedAt, excluido_em: rec.deletedAt ?? null });
    }
  }
  for (const { prefix, key } of PERFIL_MAPAS) {
    for (const rec of Object.values(data[key]) as Syncable[]) {
      rows.push({
        colecao: 'perfil',
        id: prefix + rec.id,
        dados: rec,
        atualizado_em: rec.updatedAt,
        excluido_em: rec.deletedAt ?? null,
      });
    }
  }
  return rows;
}

/** Passa por cada item que o servidor ainda não tem na versão atual (sem montar as linhas dos outros). */
function visitDirty(data: DunaData, synced: SyncedMap, onDirty: (make: () => Row) => void): void {
  const check = (colecao: Colecao, id: string, dados: unknown, updatedAt: string, deletedAt: string | null) => {
    if (synced[rowKey(colecao, id)] !== updatedAt) {
      onDirty(() => ({ colecao, id, dados, atualizado_em: updatedAt, excluido_em: deletedAt }));
    }
  };
  check('perfil', 'settings', data.settings, data.settings.updatedAt, null);
  check('perfil', 'character', data.character, data.character.updatedAt, null);
  for (const { colecao, key } of MAPAS) {
    for (const rec of Object.values(data[key]) as Syncable[]) check(colecao, rec.id, rec, rec.updatedAt, rec.deletedAt ?? null);
  }
  for (const { prefix, key } of PERFIL_MAPAS) {
    for (const rec of Object.values(data[key]) as Syncable[]) check('perfil', prefix + rec.id, rec, rec.updatedAt, rec.deletedAt ?? null);
  }
}

/** O que mudou neste aparelho desde a última sincronização. */
export function dirtyRows(data: DunaData, synced: SyncedMap): Row[] {
  const out: Row[] = [];
  visitDirty(data, synced, (make) => out.push(make()));
  return out;
}

/** Quantos itens ainda faltam chegar à nuvem. */
export function countDirty(data: DunaData, synced: SyncedMap): number {
  let n = 0;
  visitDirty(data, synced, () => n++);
  return n;
}

function updatedAtOf(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const u = (value as { updatedAt?: unknown }).updatedAt;
  return typeof u === 'string' ? u : null;
}

/**
 * Aplica o que veio do servidor: em cada item, a versão mais recente vence.
 * Alterações locais mais novas ficam (e serão enviadas depois). Muda `d` e
 * `synced` no lugar (pensado para rodar dentro de um rascunho do Immer).
 * Devolve quantos itens mudaram.
 */
export function applyRemoteRows(d: DunaData, rows: RemoteRow[], synced: SyncedMap): number {
  let applied = 0;
  for (const row of rows) {
    const remoteAt = updatedAtOf(row.dados);
    if (!remoteAt) continue;
    const key = rowKey(row.colecao, row.id);

    if (row.colecao === 'perfil') {
      const field = row.id === 'settings' ? 'settings' : row.id === 'character' ? 'character' : null;
      if (!field) {
        const map = PERFIL_MAPAS.find((m) => row.id.startsWith(m.prefix));
        if (!map) continue;
        const target = d[map.key] as Record<string, Syncable>;
        const id = row.id.slice(map.prefix.length);
        if (mergeRecord(target, id, row.dados, remoteAt)) applied++;
        if (target[id].updatedAt === remoteAt) synced[key] = remoteAt;
        continue;
      }
      const local = d[field];
      if (remoteAt > local.updatedAt) {
        if (field === 'settings') d.settings = { ...d.settings, ...(row.dados as Partial<DunaData['settings']>) };
        else {
          const remote = row.dados as Partial<DunaData['character']>;
          d.character = { ...d.character, ...remote, look: { ...d.character.look, ...remote.look } };
        }
        applied++;
      }
      if (d[field].updatedAt === remoteAt) synced[key] = remoteAt;
      continue;
    }

    const map = MAPAS.find((m) => m.colecao === row.colecao);
    if (!map) continue;
    const target = d[map.key] as Record<string, Syncable>;
    if (mergeRecord(target, row.id, row.dados, remoteAt)) applied++;
    if (target[row.id].updatedAt === remoteAt) synced[key] = remoteAt;
  }
  return applied;
}

/** A versão mais recente vence. Devolve true se a do servidor entrou. */
function mergeRecord(target: Record<string, Syncable>, id: string, dados: unknown, remoteAt: string): boolean {
  const local = target[id];
  if (local && remoteAt <= local.updatedAt) return false;
  target[id] = dados as Syncable;
  return true;
}

/**
 * Aparelho novo, ainda sem uso: tudo que ele tem é padrão e não deve
 * sobrescrever os dados da conta.
 */
export function yieldToAccount(d: DunaData): void {
  d.settings.updatedAt = EPOCH;
  d.character.updatedAt = EPOCH;
  for (const r of Object.values(d.routines)) r.updatedAt = EPOCH;
}

/** Todas as coleções de itens do DunaData. */
const ITEM_KEYS = [...MAPAS.map((m) => m.key), ...PERFIL_MAPAS.map((m) => m.key)] as const;

/**
 * Linha `perfil/reinicio`: a nuvem grava quando todos os dados da conta são
 * apagados (Configurações → Apagar todos os dados), com a hora em `updatedAt`.
 */
export const RESET_ROW_ID = 'reinicio';
export const RESET_KEY = rowKey('perfil', RESET_ROW_ID);

/** Hora do apagão, se a linha de reinício estiver entre as recebidas. */
export function resetMarkerAt(rows: RemoteRow[]): string | null {
  const row = rows.find((r) => r.colecao === 'perfil' && r.id === RESET_ROW_ID);
  return row ? updatedAtOf(row.dados) : null;
}

/**
 * Os dados da conta foram apagados em outro aparelho (em `at`): some daqui
 * tudo o que é de antes disso. O que foi feito depois fica (e vai para a
 * nuvem). Perfil e personagem voltam ao começo, mas perdem para os da conta.
 */
export function forgetBefore(d: DunaData, at: string): void {
  const fresh = createInitialData();
  yieldToAccount(fresh);
  for (const key of ITEM_KEYS) {
    const coll = d[key] as Record<string, Syncable>;
    for (const id of Object.keys(coll)) if (coll[id].updatedAt <= at) delete coll[id];
  }
  if (d.settings.updatedAt <= at) d.settings = fresh.settings;
  if (d.character.updatedAt <= at) d.character = fresh.character;
  if (!Object.keys(d.routines).length) d.routines = fresh.routines;
}

/** Uma hora depois de `other` quando ele está à frente de `now` (relógio de outro aparelho adiantado). */
function after(now: string, other: string | undefined): string {
  return other && other >= now ? new Date(Date.parse(other) + 1).toISOString() : now;
}

/**
 * Restaurar backup num aparelho ligado à conta: o backup tem que valer em
 * todos os aparelhos. O que difere do que está aqui ganha a hora de agora (a
 * versão mais nova vence na sincronização) e o que não existe no backup é
 * apagado com a marca de apagado, que também vai para a nuvem. O que é igual
 * fica como está (não precisa ir de novo).
 */
export function restoreOver(current: DunaData, backup: DunaData, now: string): DunaData {
  const out: DunaData = { ...backup };
  for (const key of ITEM_KEYS) {
    const cur = current[key] as Record<string, Syncable>;
    const bak = backup[key] as Record<string, Syncable>;
    const next: Record<string, Syncable> = {};
    for (const id of Object.keys(bak)) {
      const b = bak[id];
      const c = cur[id];
      next[id] = c && c.updatedAt === b.updatedAt ? c : { ...b, updatedAt: after(now, c?.updatedAt) };
    }
    for (const id of Object.keys(cur)) {
      if (Object.prototype.hasOwnProperty.call(next, id)) continue;
      const c = cur[id];
      if (c.deletedAt) {
        next[id] = c;
        continue;
      }
      const at = after(now, c.updatedAt);
      const gone = { ...c, deletedAt: at, updatedAt: at };
      // Nota apagada não leva o conteúdo para a nuvem (igual a "apagar de vez").
      next[id] = key === 'notes' ? Object.assign(gone, { title: '', text: '', content: null, tags: [] }) : gone;
    }
    (out as unknown as Record<string, Record<string, Syncable>>)[key] = next;
  }
  out.settings =
    current.settings.updatedAt === backup.settings.updatedAt ? current.settings : { ...backup.settings, updatedAt: after(now, current.settings.updatedAt) };
  out.character =
    current.character.updatedAt === backup.character.updatedAt
      ? current.character
      : { ...backup.character, updatedAt: after(now, current.character.updatedAt) };
  return out;
}
