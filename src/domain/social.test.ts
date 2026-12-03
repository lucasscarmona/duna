import { describe, expect, it } from 'vitest';
import {
  challengeDaysLeft,
  challengeState,
  challengesToReward,
  challengeTotal,
  codeFromInvite,
  formatChallengeValue,
  formatFriendCode,
  inviteUrl,
  isFriendCode,
  normalizeFriendCode,
  rankEntries,
  rankingWeek,
  socialDays,
  suggestGoal,
  type Challenge,
  type RankingEntry,
} from './social';
import { mkBlock, mkLog } from './test-helpers';
import type { FocusSession, Habit, HabitLog } from './types';

const base = { createdAt: '', updatedAt: '', deletedAt: null };

describe('código de amigo', () => {
  it('aceita minúsculas, espaços e hífen', () => {
    expect(normalizeFriendCode(' abcd-efgh ')).toBe('ABCDEFGH');
    expect(isFriendCode('abcd efgh')).toBe(true);
    expect(isFriendCode('ABCD-EFG')).toBe(false);
    // I, O, 0 e 1 não existem nos códigos.
    expect(isFriendCode('ABCDEFG1')).toBe(false);
    expect(isFriendCode('ABCDEFGO')).toBe(false);
  });

  it('mostra em dois blocos', () => {
    expect(formatFriendCode('abcdefgh')).toBe('ABCD-EFGH');
    expect(formatFriendCode('abc')).toBe('ABC');
  });

  it('monta e lê o link de convite', () => {
    const url = inviteUrl('abcd-efgh', 'https://meuduna.com');
    expect(url).toBe('https://meuduna.com/#/amigos?codigo=ABCDEFGH');
    expect(inviteUrl('ABCDEFGH', 'https://meuduna.com/#/hoje')).toBe(url);
    expect(codeFromInvite(url)).toBe('ABCDEFGH');
    expect(codeFromInvite('#/amigos?codigo=abcd-efgh')).toBe('ABCDEFGH');
    expect(codeFromInvite('#/amigos?codigo=XX')).toBeNull();
    expect(codeFromInvite('#/amigos')).toBeNull();
  });
});

describe('semana do ranking', () => {
  it('vai de segunda a domingo', () => {
    expect(rankingWeek('2026-12-03')).toBe('2026-11-30'); // quinta
    expect(rankingWeek('2026-11-30')).toBe('2026-11-30'); // segunda
    expect(rankingWeek('2026-12-06')).toBe('2026-11-30'); // domingo
  });
});

describe('socialDays', () => {
  const empty = { blocks: {}, logs: {}, focus: {}, habits: {}, habitLogs: {} };

  it('resume cada dia de hoje para trás', () => {
    const a = mkBlock({ startMin: 8 * 60 });
    const b = mkBlock({ startMin: 10 * 60 });
    const c = mkBlock({ startMin: 14 * 60 });
    const logs = {
      [mkLog(a, '2026-12-02').id]: mkLog(a, '2026-12-02', 'done'),
      [mkLog(b, '2026-12-02').id]: mkLog(b, '2026-12-02', 'partial'),
      [mkLog(c, '2026-12-02').id]: mkLog(c, '2026-12-02', 'skipped'),
    };
    const days = socialDays({ ...empty, blocks: { [a.id]: a, [b.id]: b, [c.id]: c }, logs }, '2026-12-03', 23 * 60, 7);
    expect(days).toHaveLength(7);
    expect(days[0].dia).toBe('2026-12-03');
    expect(days[6].dia).toBe('2026-11-27');
    // Ontem: 3 tarefas, uma feita, uma parcial e uma pulada com motivo (vale meio, como a parcial).
    expect(days[1]).toMatchObject({ dia: '2026-12-02', previstas: 3, feitas: 2, tarefas: 1 });
    // Domingo e sábado: nada agendado.
    expect(days[4]).toMatchObject({ dia: '2026-11-29', previstas: 0, feitas: 0 });
    // Sexta sem marcar nada: as três contam e nenhuma foi feita.
    expect(days[6]).toMatchObject({ dia: '2026-11-27', previstas: 3, feitas: 0 });
  });

  it('hoje só conta o que já começou ou já foi marcado', () => {
    const a = mkBlock({ startMin: 8 * 60 });
    const b = mkBlock({ startMin: 10 * 60 });
    const c = mkBlock({ startMin: 20 * 60 });
    const logs = { [mkLog(c, '2026-12-03').id]: mkLog(c, '2026-12-03', 'done') };
    const [today] = socialDays({ ...empty, blocks: { [a.id]: a, [b.id]: b, [c.id]: c }, logs }, '2026-12-03', 9 * 60, 1);
    // a já começou (conta, não feita); b ainda não começou (fora); c marcada antes da hora (conta, feita).
    expect(today).toMatchObject({ previstas: 2, feitas: 1, tarefas: 1 });
  });

  it('ignora tarefas apagadas', () => {
    const a = mkBlock({ deletedAt: '2026-12-01T00:00:00Z' });
    const [today] = socialDays({ ...empty, blocks: { [a.id]: a } }, '2026-12-03', 23 * 60, 1);
    expect(today.previstas).toBe(0);
  });

  it('soma foco e hábitos cumpridos', () => {
    const focus: Record<string, FocusSession> = {
      f1: { ...base, id: 'f1', date: '2026-12-03', startedAt: '', minutes: 25.4, seriesId: null, title: '', completed: true },
      f2: { ...base, id: 'f2', date: '2026-12-03', startedAt: '', minutes: 30, seriesId: null, title: '', completed: false },
      f3: { ...base, id: 'f3', date: '2026-10-01', startedAt: '', minutes: 60, seriesId: null, title: '', completed: true },
      f4: { ...base, id: 'f4', date: '2026-12-03', startedAt: '', minutes: 60, seriesId: null, title: '', completed: true, deletedAt: 'x' },
    };
    const habit = (id: string, target: number): Habit => ({
      ...base,
      id,
      title: id,
      icon: 'leaf',
      color: 'ceu',
      category: 'saude',
      target,
      days: [1, 2, 3, 4, 5, 6, 7],
      since: '2026-11-01',
    });
    const habits = { agua: habit('agua', 8), ler: habit('ler', 1) };
    const hl = (habitId: string, count: number): HabitLog => ({ ...base, id: `${habitId}:2026-12-03`, habitId, date: '2026-12-03', count });
    const habitLogs = { a: hl('agua', 5), b: hl('ler', 1), c: hl('sumiu', 3) };
    const [today] = socialDays({ ...empty, focus, habits, habitLogs }, '2026-12-03', 12 * 60, 1);
    expect(today.foco_min).toBe(55);
    // Água ainda não chegou à meta; o hábito apagado não conta.
    expect(today.habitos).toBe(1);
  });
});

const entry = (nome: string, previstas: number, feitas: number, extra: Partial<RankingEntry> = {}): RankingEntry => ({
  codigo: nome.toUpperCase().padEnd(8, 'X'),
  nome,
  visual: {},
  nivel: 1,
  sequencia: 0,
  eu: false,
  previstas,
  feitas,
  dias: 5,
  bons: 0,
  ...extra,
});

describe('rankEntries', () => {
  it('ordena pela porcentagem, não pelo volume', () => {
    const r = rankEntries([entry('Muito', 50, 30), entry('Pouco', 10, 10), entry('Meio', 20, 15)]);
    expect(r.map((e) => e.nome)).toEqual(['Pouco', 'Meio', 'Muito']);
    expect(r.map((e) => e.position)).toEqual([1, 2, 3]);
    expect(r[0].pct).toBe(1);
  });

  it('desempata por dias bons e depois por sequência', () => {
    const r = rankEntries([
      entry('Ana', 10, 8, { bons: 3, sequencia: 2 }),
      entry('Bia', 10, 8, { bons: 4, sequencia: 1 }),
      entry('Caio', 10, 8, { bons: 3, sequencia: 9 }),
    ]);
    expect(r.map((e) => e.nome)).toEqual(['Bia', 'Caio', 'Ana']);
  });

  it('empate de verdade divide a posição', () => {
    const r = rankEntries([entry('Ana', 3, 2), entry('Bia', 6, 4), entry('Caio', 10, 1)]);
    expect(r.map((e) => [e.nome, e.position])).toEqual([
      ['Ana', 1],
      ['Bia', 1],
      ['Caio', 3],
    ]);
  });

  it('quem não teve rotina vai para o fim, sem posição', () => {
    const r = rankEntries([entry('Zé', 0, 0), entry('Ana', 0, 0), entry('Bia', 4, 1)]);
    expect(r.map((e) => [e.nome, e.position, e.pct])).toEqual([
      ['Bia', 1, 0.25],
      ['Ana', null, null],
      ['Zé', null, null],
    ]);
  });
});

const challenge = (over: Partial<Challenge> = {}): Challenge => ({
  id: 'd1',
  titulo: 'Semana constante',
  tipo: 'dias_bons',
  meta: 10,
  inicio: '2026-12-01',
  fim: '2026-12-07',
  criador: 'Ana',
  aceito: true,
  membros: [
    { codigo: 'AAAAAAAA', nome: 'Ana', visual: {}, nivel: 3, eu: true, aceito: true, valor: 4 },
    { codigo: 'BBBBBBBB', nome: 'Bia', visual: {}, nivel: 5, eu: false, aceito: true, valor: 3 },
    { codigo: 'CCCCCCCC', nome: 'Caio', visual: {}, nivel: 2, eu: false, aceito: false, valor: 7 },
  ],
  ...over,
});

describe('desafios', () => {
  it('soma só quem aceitou', () => {
    expect(challengeTotal(challenge())).toBe(7);
  });

  it('acompanha o estado', () => {
    expect(challengeState(challenge({ aceito: false }), '2026-12-03')).toBe('convite');
    expect(challengeState(challenge(), '2026-12-03')).toBe('andamento');
    expect(challengeState(challenge({ inicio: '2026-12-05' }), '2026-12-03')).toBe('em-breve');
    expect(challengeState(challenge(), '2026-12-08')).toBe('encerrado');
    expect(challengeState(challenge({ meta: 7 }), '2026-12-03')).toBe('concluido');
    // Cumprido continua cumprido depois do fim.
    expect(challengeState(challenge({ meta: 7 }), '2026-12-20')).toBe('concluido');
  });

  it('conta os dias que faltam', () => {
    expect(challengeDaysLeft(challenge(), '2026-12-03')).toBe(5);
    expect(challengeDaysLeft(challenge(), '2026-12-07')).toBe(1);
    expect(challengeDaysLeft(challenge(), '2026-12-08')).toBe(0);
    expect(challengeDaysLeft(challenge({ inicio: '2026-12-05' }), '2026-12-03')).toBe(3);
  });

  it('recompensa uma vez, só para quem aceitou e só quando cumpre', () => {
    const done = challenge({ id: 'ok', meta: 7 });
    const list = [done, challenge({ id: 'longe' }), challenge({ id: 'convite', meta: 1, aceito: false })];
    expect(challengesToReward(list, () => false).map((c) => c.id)).toEqual(['ok']);
    expect(challengesToReward(list, (id) => id === 'ok')).toEqual([]);
  });

  it('sugere metas redondas', () => {
    expect(suggestGoal('dias_bons', 3, 7)).toBe(13); // 0,6 × 3 × 7 = 12,6
    expect(suggestGoal('tarefas', 2, 7)).toBe(40); // 42 → 40
    expect(suggestGoal('foco', 2, 7)).toBe(420);
    expect(suggestGoal('habitos', 1, 1)).toBe(5); // nunca abaixo de um passo
  });

  it('escreve o valor com a unidade', () => {
    expect(formatChallengeValue('dias_bons', 1)).toBe('1 dia bom');
    expect(formatChallengeValue('dias_bons', 12)).toBe('12 dias bons');
    expect(formatChallengeValue('tarefas', 1500)).toBe('1.500 tarefas');
    expect(formatChallengeValue('habitos', 0)).toBe('0 hábitos');
    expect(formatChallengeValue('foco', 0)).toBe('0 min');
    expect(formatChallengeValue('foco', 210)).toBe('3h30');
  });
});
