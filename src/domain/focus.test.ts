import { describe, expect, it } from 'vitest';
import { advanceFocus, cyclesThatFit, formatClock, nextCycle, pauseFocus, remainingMs, resumeFocus, startFocus, stopFocus } from './focus';

const MIN = 60_000;
const T0 = 1_000_000;

const run = (cycles = 2) =>
  startFocus(
    { id: 'r', seriesId: 's', date: '2026-12-02', title: 'Estudar', icon: 'book-open', color: 'ceu', focusMin: 25, breakMin: 5, cycles, markDone: true },
    T0,
  );

describe('modo foco', () => {
  it('ciclos que cabem no tempo da tarefa', () => {
    expect(cyclesThatFit(60, 25, 5)).toBe(2); // 25 + 5 + 25
    expect(cyclesThatFit(54, 25, 5)).toBe(1);
    expect(cyclesThatFit(10, 25, 5)).toBe(1);
    expect(cyclesThatFit(600, 25, 5)).toBe(8);
  });

  it('foco → pausa → espera → próximo ciclo → fim', () => {
    let r = run();
    expect(remainingMs(r, T0 + 5 * MIN)).toBe(20 * MIN);
    let step = advanceFocus(r, T0 + 25 * MIN);
    expect(step.events).toEqual([{ type: 'foco-fim', cycle: 1, minutes: 25, startedAt: T0, last: false }]);
    expect(step.run.phase).toBe('pausa');
    r = step.run;
    step = advanceFocus(r, T0 + 31 * MIN);
    expect(step.events).toEqual([{ type: 'pausa-fim' }]);
    expect(step.run.phase).toBe('pronto');
    r = nextCycle(step.run, T0 + 32 * MIN);
    expect(r).toMatchObject({ phase: 'foco', cycle: 2 });
    step = advanceFocus(r, T0 + 57 * MIN);
    expect(step.events).toEqual([{ type: 'foco-fim', cycle: 2, minutes: 25, startedAt: T0 + 32 * MIN, last: true }]);
    expect(step.run).toMatchObject({ phase: 'fim', focusedMin: 50 });
  });

  it('alcança o que passou com o app fechado, de uma vez', () => {
    const step = advanceFocus(run(), T0 + 90 * MIN);
    expect(step.events.map((e) => e.type)).toEqual(['foco-fim', 'pausa-fim']);
    expect(step.run.phase).toBe('pronto');
  });

  it('pausar segura o tempo; continuar empurra o fim', () => {
    let r = pauseFocus(run(), T0 + 10 * MIN);
    expect(advanceFocus(r, T0 + 60 * MIN).events).toEqual([]);
    expect(remainingMs(r, T0 + 60 * MIN)).toBe(15 * MIN);
    r = resumeFocus(r, T0 + 20 * MIN);
    expect(remainingMs(r, T0 + 20 * MIN)).toBe(15 * MIN);
    expect(advanceFocus(r, T0 + 35 * MIN).events[0]).toMatchObject({ type: 'foco-fim', startedAt: T0 + 10 * MIN });
  });

  it('terminar antes conta os minutos do ciclo interrompido', () => {
    const stopped = stopFocus(run(), T0 + 12.5 * MIN);
    expect(stopped.partialMin).toBe(12);
    expect(stopped.run.phase).toBe('fim');
    expect(formatClock(5 * MIN + 7000)).toBe('05:07');
    expect(formatClock(999)).toBe('00:01');
  });
});
