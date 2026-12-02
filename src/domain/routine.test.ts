import { describe, expect, it } from 'vitest';
import {
  blocksOn,
  findOverlaps,
  layoutColumns,
  occursOn,
  planBlockDelete,
  planBlockEdit,
  templateSegments,
  weeklyLoad,
} from './routine';
import { mkBlock } from './test-helpers';

const ids = { newId: 'novo', now: '2026-12-02T12:00:00Z' };

describe('ocorrências da rotina', () => {
  it('respeita dias da semana e validade da versão', () => {
    const b = mkBlock({ days: [1, 3], validFrom: '2026-11-15', validTo: '2026-12-01' });
    expect(occursOn(b, '2026-11-30')).toBe(true);
    expect(occursOn(b, '2026-12-01')).toBe(false);
    expect(occursOn(b, '2026-12-02')).toBe(false);
    expect(occursOn(b, '2026-11-11')).toBe(false);
  });

  it('ordena o dia pelo horário', () => {
    const a = mkBlock({ startMin: 600, title: 'B' });
    const b = mkBlock({ startMin: 480, title: 'A' });
    expect(blocksOn([a, b], '2026-12-02').map((x) => x.title)).toEqual(['A', 'B']);
  });

  it('bloco que passa da meia-noite continua no dia seguinte', () => {
    const sono = mkBlock({ days: [1], startMin: 23 * 60, durationMin: 8 * 60 });
    const seg = templateSegments([sono], 1);
    const ter = templateSegments([sono], 2);
    expect(seg[0]).toMatchObject({ start: 1380, end: 1440, continued: false });
    expect(ter[0]).toMatchObject({ start: 0, end: 420, continued: true });
    const domingo = mkBlock({ days: [7], startMin: 23 * 60, durationMin: 120 });
    expect(templateSegments([domingo], 1)[0]).toMatchObject({ start: 0, end: 60, continued: true });
  });
});

describe('edição sem reescrever o passado', () => {
  it('cria nova versão quando a tarefa já tem histórico', () => {
    const b = mkBlock({ validFrom: '2026-11-01', startMin: 480 });
    const plan = planBlockEdit(b, { startMin: 540 }, '2026-12-02', ids);
    expect(plan.update.validTo).toBe('2026-12-01');
    expect(plan.create).toMatchObject({ id: 'novo', seriesId: b.seriesId, startMin: 540, validFrom: '2026-12-02', validTo: null });
  });

  it('edita no lugar quando a tarefa foi criada hoje', () => {
    const b = mkBlock({ validFrom: '2026-12-02' });
    const plan = planBlockEdit(b, { title: 'Novo nome' }, '2026-12-02', ids);
    expect(plan.create).toBeNull();
    expect(plan.update.title).toBe('Novo nome');
  });

  it('observações não criam versão nova', () => {
    const b = mkBlock({ validFrom: '2026-11-01' });
    expect(planBlockEdit(b, { notes: 'levar garrafa' }, '2026-12-02', ids).create).toBeNull();
  });

  it('mesmos dias em outra ordem não contam como mudança', () => {
    const b = mkBlock({ validFrom: '2026-11-01', days: [1, 3] });
    expect(planBlockEdit(b, { days: [3, 1] }, '2026-12-02', ids).create).toBeNull();
  });

  it('excluir mantém o passado', () => {
    const antiga = mkBlock({ validFrom: '2026-11-01' });
    expect(planBlockDelete(antiga, '2026-12-02', ids.now)).toMatchObject({ validTo: '2026-12-01' });
    const nova = mkBlock({ validFrom: '2026-12-02' });
    expect(planBlockDelete(nova, '2026-12-02', ids.now)).toMatchObject({ deletedAt: ids.now });
  });
});

describe('grade e carga horária', () => {
  it('coloca sobrepostos lado a lado', () => {
    const placed = layoutColumns([
      { start: 0, end: 60 },
      { start: 30, end: 90 },
      { start: 100, end: 120 },
    ]);
    expect(placed.map((p) => [p.col, p.cols])).toEqual([
      [0, 2],
      [1, 2],
      [0, 1],
    ]);
  });

  it('soma horas por dia e por categoria', () => {
    const load = weeklyLoad([
      mkBlock({ days: [1, 2], durationMin: 120, category: 'estudo' }),
      mkBlock({ days: [1], durationMin: 60, category: 'saude' }),
    ]);
    expect(load.totalMin).toBe(300);
    expect(load.byDay[1]).toBe(180);
    expect(load.byCategory.estudo).toBe(240);
  });

  it('acha sobreposições, ignorando a própria série', () => {
    const aula = mkBlock({ title: 'Aula', days: [1, 2], startMin: 480, durationMin: 240 });
    const hits = findOverlaps([aula], { days: [2, 3], startMin: 600, durationMin: 60 });
    expect(hits).toHaveLength(1);
    expect(hits[0].day).toBe(2);
    expect(findOverlaps([aula], { seriesId: aula.seriesId, days: [1], startMin: 480, durationMin: 60 })).toHaveLength(0);
  });
});
