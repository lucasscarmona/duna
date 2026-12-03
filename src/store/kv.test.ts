import { describe, expect, it } from 'vitest';
import { memoryKV, withFallback, type KV } from './kv';

function flaky(base: KV, failures: number): KV & { calls: number } {
  const kv = {
    calls: 0,
    async all() {
      kv.calls++;
      if (kv.calls <= failures) throw new Error('IndexedDB indisponível');
      return base.all();
    },
    getMany: (keys: string[]) => base.getMany(keys),
    apply: (puts: [string, unknown][], dels: string[]) => base.apply(puts, dels),
  };
  return kv;
}

describe('IndexedDB com o localStorage de reserva', () => {
  it('IndexedDB não abre: lê e grava no localStorage', async () => {
    const idb = memoryKV();
    const ls = memoryKV({ 'v2:meta': { format: 2, version: 1 }, 'v2:r:notes:a': { id: 'a' } });
    const kv = withFallback(flaky(idb, 99), ls);
    const rows = await kv.all();
    expect(rows.map(([k]) => k).sort()).toEqual(['v2:meta', 'v2:r:notes:a']);
    await kv.apply([['v2:r:notes:b', { id: 'b' }]], []);
    expect(ls.dump()['v2:r:notes:b']).toEqual({ id: 'b' });
    expect(idb.dump()).toEqual({});
  });

  it('um tropeço só: tenta de novo e continua no IndexedDB', async () => {
    const idb = memoryKV({ 'v2:meta': { format: 2, version: 1 } });
    const ls = memoryKV();
    const primary = flaky(idb, 1);
    const kv = withFallback(primary, ls);
    expect((await kv.all()).map(([k]) => k)).toEqual(['v2:meta']);
    expect(primary.calls).toBe(2);
    await kv.apply([['v2:r:notes:x', { id: 'x' }]], []);
    expect(idb.dump()['v2:r:notes:x']).toEqual({ id: 'x' });
    expect(ls.dump()).toEqual({});
  });

  it('dados que ficaram no localStorage passam para o IndexedDB', async () => {
    const idb = memoryKV();
    const ls = memoryKV({ 'v2:meta': { format: 2, version: 1 }, 'v2:r:notes:a': { id: 'a' } });
    const kv = withFallback(idb, ls);
    const rows = await kv.all();
    expect(rows.map(([k]) => k).sort()).toEqual(['v2:meta', 'v2:r:notes:a']);
    expect(Object.keys(idb.dump()).sort()).toEqual(['v2:meta', 'v2:r:notes:a']);
    expect(ls.dump()).toEqual({});
  });

  it('IndexedDB já em uso: o localStorage não é tocado', async () => {
    const idb = memoryKV({ 'v2:meta': { format: 2, version: 1 }, 'v2:r:notes:a': { id: 'a' } });
    const ls = memoryKV({ 'v2:meta': { format: 2, version: 1 }, 'v2:r:notes:velha': { id: 'velha' } });
    const kv = withFallback(idb, ls);
    expect((await kv.all()).map(([k]) => k).sort()).toEqual(['v2:meta', 'v2:r:notes:a']);
    expect(Object.keys(ls.dump()).length).toBe(2);
  });
});
