import type { DunaData, Syncable } from '../domain/types';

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

/** O que mudou neste aparelho desde a última sincronização. */
export function dirtyRows(data: DunaData, synced: SyncedMap): Row[] {
  return collectRows(data).filter((r) => synced[rowKey(r.colecao, r.id)] !== r.atualizado_em);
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
