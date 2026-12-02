import { describe, expect, it } from 'vitest';
import { mkBlock } from '../domain/test-helpers';
import { createInitialData } from '../store/initial';
import { applyRemoteRows, collectRows, dirtyRows, EPOCH, rowKey, yieldToAccount, type RemoteRow, type SyncedMap } from './records';

const T1 = '2026-12-02T10:00:00.000Z';
const T2 = '2026-12-02T11:00:00.000Z';

function remote(colecao: RemoteRow['colecao'], id: string, dados: unknown): RemoteRow {
  return { colecao, id, dados, servidor_em: '2026-12-02T12:00:00+00:00' };
}

describe('sincronização: o que enviar', () => {
  it('na primeira vez tudo é novo; depois, só o que mudou', () => {
    const d = createInitialData();
    d.blocks.b1 = mkBlock({ id: 'b1', updatedAt: T1 });
    const all = collectRows(d);
    expect(all.map((r) => r.colecao)).toEqual(['perfil', 'perfil', 'rotinas', 'blocos']);
    const synced: SyncedMap = {};
    for (const r of all) synced[rowKey(r.colecao, r.id)] = r.atualizado_em;
    expect(dirtyRows(d, synced)).toHaveLength(0);
    d.blocks.b1 = { ...d.blocks.b1, title: 'Novo', updatedAt: T2 };
    expect(dirtyRows(d, synced).map((r) => r.id)).toEqual(['b1']);
  });

  it('exclusão vai como excluido_em', () => {
    const d = createInitialData();
    d.notes.n1 = { id: 'n1', title: '', content: null, text: '', color: 'ouro', emoji: '📝', tags: [], pinned: false, trashedAt: null, createdAt: T1, updatedAt: T2, deletedAt: T2 };
    const row = collectRows(d).find((r) => r.id === 'n1')!;
    expect(row.excluido_em).toBe(T2);
  });
});

describe('sincronização: o que chega', () => {
  it('a versão mais nova vence e marca como sincronizada', () => {
    const d = createInitialData();
    d.blocks.b1 = mkBlock({ id: 'b1', title: 'Local', updatedAt: T1 });
    const synced: SyncedMap = {};
    const n = applyRemoteRows(d, [remote('blocos', 'b1', { ...d.blocks.b1, title: 'Remoto', updatedAt: T2 })], synced);
    expect(n).toBe(1);
    expect(d.blocks.b1.title).toBe('Remoto');
    expect(synced['blocos/b1']).toBe(T2);
  });

  it('alteração local mais nova fica e continua pendente', () => {
    const d = createInitialData();
    d.blocks.b1 = mkBlock({ id: 'b1', title: 'Local', updatedAt: T2 });
    const synced: SyncedMap = {};
    applyRemoteRows(d, [remote('blocos', 'b1', { ...d.blocks.b1, title: 'Remoto', updatedAt: T1 })], synced);
    expect(d.blocks.b1.title).toBe('Local');
    expect(synced['blocos/b1']).toBeUndefined();
    expect(dirtyRows(d, synced).some((r) => r.id === 'b1')).toBe(true);
  });

  it('item que só existe no servidor é criado', () => {
    const d = createInitialData();
    applyRemoteRows(d, [remote('agenda', 'a1', { id: 'a1', title: 'Prova', updatedAt: T1, deletedAt: null })], {});
    expect(d.agenda.a1).toBeDefined();
  });

  it('aparelho novo adota o perfil e o personagem da conta', () => {
    const d = createInitialData();
    yieldToAccount(d);
    expect(d.settings.updatedAt).toBe(EPOCH);
    applyRemoteRows(
      d,
      [
        remote('perfil', 'settings', { ...d.settings, displayName: 'Lu', onboarded: true, updatedAt: T1 }),
        remote('perfil', 'character', { name: 'Sol', look: { skin: 3 }, updatedAt: T1 }),
      ],
      {},
    );
    expect(d.settings.onboarded).toBe(true);
    expect(d.settings.displayName).toBe('Lu');
    expect(d.character.name).toBe('Sol');
    // campos que faltarem no remoto continuam com o padrão
    expect(d.character.look.hairStyle).toBe('curto');
    expect(d.character.look.skin).toBe(3);
  });

  it('ignora linhas sem data de atualização', () => {
    const d = createInitialData();
    expect(applyRemoteRows(d, [remote('notas', 'x', { id: 'x' }), remote('perfil', 'outro', { updatedAt: T1 })], {})).toBe(0);
  });
});

describe('sincronização: recompensas pessoais (coleção perfil)', () => {
  const reward = (updatedAt: string, title = 'Série') => ({
    id: 'r1',
    title,
    emoji: '🎬',
    price: 80,
    createdAt: T1,
    updatedAt,
    deletedAt: null,
  });

  it('vão como linhas do perfil com prefixo no id', () => {
    const d = createInitialData();
    d.rewards.r1 = reward(T1);
    const row = collectRows(d).find((r) => r.id === 'recompensa:r1')!;
    expect(row.colecao).toBe('perfil');
    expect(row.dados).toEqual(d.rewards.r1);
  });

  it('chegam do servidor e a mais nova vence', () => {
    const d = createInitialData();
    d.rewards.r1 = reward(T1, 'Local');
    const synced: SyncedMap = {};
    expect(applyRemoteRows(d, [remote('perfil', 'recompensa:r1', reward(T2, 'Remota'))], synced)).toBe(1);
    expect(d.rewards.r1.title).toBe('Remota');
    expect(synced['perfil/recompensa:r1']).toBe(T2);
    expect(applyRemoteRows(d, [remote('perfil', 'recompensa:r1', reward(T1, 'Velha'))], synced)).toBe(0);
    expect(d.rewards.r1.title).toBe('Remota');
  });

  it('ignora linhas do perfil que não conhece', () => {
    const d = createInitialData();
    expect(applyRemoteRows(d, [remote('perfil', 'futuro:x', { updatedAt: T2 })], {})).toBe(0);
  });
});
