import { describe, expect, it } from 'vitest';
import { addDays } from '../lib/dates';
import { createInitialData } from '../store/initial';
import { buildReminders, dateAt, MORNING_OPTIONS, STREAK_OPTIONS } from './reminders';
import { mkBlock, mkLog } from './test-helpers';
import type { AgendaItem, DunaData, RoutineBlock, TaskLog, Weekday } from './types';

const logs = (...list: TaskLog[]) => Object.fromEntries(list.map((l) => [l.id, l]));

const ALL_DAYS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];
// Quinta, 3 de dezembro de 2026, 9h.
const NOW = new Date(2026, 11, 3, 9, 0);
const TODAY = '2026-12-03';

function mkAgenda(partial: Partial<AgendaItem>): AgendaItem {
  return {
    id: partial.id ?? 'a1',
    type: 'compromisso',
    title: 'Dentista',
    date: TODAY,
    time: null,
    priority: 2,
    notes: '',
    subtasks: [],
    done: false,
    doneAt: null,
    doneDate: null,
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
    ...partial,
  };
}

function mkData(blocks: RoutineBlock[], extra: Partial<DunaData> = {}): DunaData {
  const d = createInitialData(NOW);
  d.settings.displayName = 'Lucas';
  d.blocks = Object.fromEntries(blocks.map((b) => [b.id, b]));
  return { ...d, ...extra };
}

const at = (date: string, min: number) => dateAt(date, min).toISOString();

describe('buildReminders', () => {
  it('avisa antes de cada tarefa que ainda vem, com horário e XP', () => {
    const estudo = mkBlock({ title: 'Estudo', days: ALL_DAYS, startMin: 10 * 60, durationMin: 60 });
    const d = mkData([estudo]);
    d.settings.reminders = { taskLead: 10, morning: null, streak: null };
    const list = buildReminders(d, NOW);
    expect(list).toHaveLength(7);
    expect(list[0]).toEqual({
      chave: `tarefa:${estudo.seriesId}:${TODAY}:600`,
      enviar_em: at(TODAY, 590),
      titulo: 'Estudo em 10 min',
      corpo: '10:00 às 11:00 · vale 14 XP',
      url: '#/',
      validade: 1500,
    });
    expect(list.map((r) => r.chave.split(':')[2])).toEqual(Array.from({ length: 7 }, (_, i) => addDays(TODAY, i)));
  });

  it('não avisa tarefa já marcada, apagada ou de outro dia da semana', () => {
    const feita = mkBlock({ title: 'Feita', days: [4], startMin: 11 * 60 });
    const apagada = mkBlock({ title: 'Apagada', days: [4], startMin: 12 * 60, deletedAt: '2026-12-01T00:00:00Z' });
    const sexta = mkBlock({ title: 'Sexta', days: [5], startMin: 12 * 60 });
    const d = mkData([feita, apagada, sexta]);
    d.settings.reminders = { taskLead: 0, morning: null, streak: null };
    d.logs = logs(mkLog(feita, TODAY, 'skipped'));
    const list = buildReminders(d, NOW);
    // A quinta que vem (dia 10) já fica fora da janela de 7 dias.
    expect(list.map((r) => r.titulo)).toEqual(['Agora: Sexta']);
    expect(list[0].chave).toContain('2026-12-04');
  });

  it('inclui o que já passou hoje (o servidor ignora), mas nada antes da virada do dia', () => {
    const cedo = mkBlock({ title: 'Cedo', days: ALL_DAYS, startMin: 2 * 60 });
    const manha = mkBlock({ title: 'Manhã', days: ALL_DAYS, startMin: 7 * 60 });
    const d = mkData([cedo, manha]);
    d.settings.reminders = { taskLead: 5, morning: null, streak: null };
    const list = buildReminders(d, NOW);
    expect(list[0].titulo).toBe('Manhã em 5 min');
    expect(list.some((r) => r.chave.includes(`:${TODAY}:120`))).toBe(false);
  });

  it('avisa a tarefa da madrugada que conta no dia anterior', () => {
    const leitura = mkBlock({ title: 'Leitura', days: ALL_DAYS, startMin: 24 * 60 + 30 });
    const d = mkData([leitura]);
    d.settings.dayStartHour = 0;
    d.settings.reminders = { taskLead: 0, morning: null, streak: null };
    const list = buildReminders(d, new Date(2026, 11, 3, 0, 10));
    expect(list[0].chave).toBe(`tarefa:${leitura.seriesId}:2026-12-02:1470`);
    expect(list[0].enviar_em).toBe(new Date(2026, 11, 3, 0, 30).toISOString());
  });

  it('agenda: compromisso com horário segue a antecedência; lembrete sai na hora, mesmo com os avisos de tarefa desligados', () => {
    const d = mkData([], {
      agenda: {
        a1: mkAgenda({ id: 'a1', title: 'Dentista', time: '14:00' }),
        a2: mkAgenda({ id: 'a2', type: 'lembrete', title: 'Pagar a luz', date: '2026-12-05', time: '08:00' }),
        a3: mkAgenda({ id: 'a3', title: 'Feito', time: '15:00', done: true }),
        a4: mkAgenda({ id: 'a4', title: 'Sem hora' }),
      },
    });
    d.settings.reminders = { taskLead: 15, morning: null, streak: null };
    expect(buildReminders(d, NOW).map((r) => [r.titulo, r.corpo, r.enviar_em, r.url])).toEqual([
      ['Dentista em 15 min', 'Compromisso às 14:00', at(TODAY, 13 * 60 + 45), '#/agenda'],
      ['Pagar a luz', 'Lembrete da agenda · 08:00', at('2026-12-05', 8 * 60), '#/agenda'],
    ]);
    d.settings.reminders = { taskLead: null, morning: null, streak: null };
    expect(buildReminders(d, NOW).map((r) => r.titulo)).toEqual(['Pagar a luz']);
  });

  it('resumo da manhã: tarefas, próxima, agenda de hoje e provas de amanhã', () => {
    const a = mkBlock({ title: 'Academia', days: [4], startMin: 6 * 60 });
    const b = mkBlock({ title: 'Estudo', days: [4], startMin: 8 * 60 });
    const c = mkBlock({ title: 'Inglês', days: [4], startMin: 19 * 60 });
    const d = mkData([a, b, c], {
      agenda: {
        p: mkAgenda({ id: 'p', type: 'prova', title: 'Prova de Física', date: '2026-12-04', time: '10:00' }),
        e: mkAgenda({ id: 'e', type: 'entrega', title: 'Relatório', time: null }),
        m: mkAgenda({ id: 'm', title: 'Reunião', time: '16:00' }),
        x: mkAgenda({ id: 'x', type: 'compromisso', title: 'Almoço', date: '2026-12-04' }),
      },
    });
    d.settings.reminders = { taskLead: null, morning: '07:30', streak: null };
    const list = buildReminders(d, new Date(2026, 11, 3, 5, 0));
    const morning = list.find((r) => r.chave === `manha:${TODAY}`)!;
    expect(morning.titulo).toBe('Bom dia, Lucas!');
    expect(morning.corpo).toBe(
      'Hoje: 3 tarefas, a próxima é Estudo às 08:00. Na agenda: Reunião às 16:00 e Relatório. Amanhã: Prova de Física às 10:00.',
    );
    expect(morning.enviar_em).toBe(at(TODAY, 7 * 60 + 30));
    // Sexta sem tarefas: só a agenda (o almoço não entra no "amanhã" de quinta, mas entra na sexta).
    expect(list.find((r) => r.chave === 'manha:2026-12-04')!.corpo).toBe('Na agenda: Prova de Física às 10:00 e Almoço.');
    // Dias sem nada não têm resumo.
    expect(list.find((r) => r.chave === 'manha:2026-12-05')).toBeUndefined();
  });

  it('sequência: avisa quanto falta para 70%, sem avisar quando já chegou ou não dá mais', () => {
    const blocks = [1, 2, 3, 4].map((i) => mkBlock({ title: `T${i}`, days: ALL_DAYS, startMin: (8 + i) * 60, validFrom: TODAY }));
    const d = mkData(blocks);
    d.settings.reminders = { taskLead: null, morning: null, streak: '21:00' };
    d.logs = logs(mkLog(blocks[0], TODAY));
    const today = buildReminders(d, NOW).find((r) => r.chave === `sequencia:${TODAY}`)!;
    expect(today.titulo).toBe('Faltam 2 tarefas para os 70% de hoje');
    expect(today.enviar_em).toBe(at(TODAY, 21 * 60));

    d.logs = logs(mkLog(blocks[0], TODAY), mkLog(blocks[1], TODAY), mkLog(blocks[2], TODAY, 'partial'));
    expect(buildReminders(d, NOW).find((r) => r.chave === `sequencia:${TODAY}`)!.titulo).toBe('Faltam 1 tarefa para os 70% de hoje');

    d.logs = logs(mkLog(blocks[0], TODAY), mkLog(blocks[1], TODAY), mkLog(blocks[2], TODAY));
    expect(buildReminders(d, NOW).find((r) => r.chave === `sequencia:${TODAY}`)).toBeUndefined();

    // Três parciais e uma aberta: mesmo fazendo a última, não chega a 70%. Não adianta avisar.
    d.logs = logs(mkLog(blocks[0], TODAY, 'partial'), mkLog(blocks[1], TODAY, 'partial'), mkLog(blocks[2], TODAY, 'partial'));
    expect(buildReminders(d, NOW).find((r) => r.chave === `sequencia:${TODAY}`)).toBeUndefined();
  });

  it('sequência em risco: fala dos dias seguidos e dos escudos', () => {
    const blocks = [1, 2].map((i) => mkBlock({ title: `T${i}`, days: ALL_DAYS, startMin: (8 + i) * 60, validFrom: '2026-11-28' }));
    const d = mkData(blocks);
    d.settings.reminders = { taskLead: null, morning: null, streak: '22:00' };
    for (let i = 1; i <= 5; i++) {
      const date = addDays(TODAY, -i);
      for (const b of blocks) {
        const log = mkLog(b, date);
        d.logs[log.id] = log;
      }
    }
    const risk = buildReminders(d, NOW).find((r) => r.chave === `sequencia:${TODAY}`)!;
    expect(risk.titulo).toBe('Sua sequência de 5 dias está em risco');
    expect(risk.corpo).toBe('Faltam 2 tarefas para chegar aos 70% hoje.');

    d.ledger = {
      e: { id: 'xp:escudo:e', source: 'escudo', sourceId: 'e', date: '2026-12-01', xp: 0, amber: -100, label: 'Escudo', category: null, createdAt: '', updatedAt: '', deletedAt: null },
    };
    const shielded = buildReminders(d, NOW).find((r) => r.chave === `sequencia:${TODAY}`)!;
    expect(shielded.titulo).toBe('Faltam 2 tarefas para os 70% de hoje');
    expect(shielded.corpo).toBe('Se não der, um escudo segura sua sequência de 5 dias.');

    // Amanhã ainda não se sabe a sequência: texto genérico.
    expect(buildReminders(d, NOW).find((r) => r.chave === 'sequencia:2026-12-04')!.corpo).toBe('Marque o que você já fez para manter a sequência.');
  });

  it('lista ordenada por horário, com no máximo 7 dias', () => {
    const blocks = [6, 12, 18].map((h) => mkBlock({ days: ALL_DAYS, startMin: h * 60 }));
    const list = buildReminders(mkData(blocks), NOW);
    const times = list.map((r) => r.enviar_em);
    expect(times).toEqual([...times].sort());
    expect(Date.parse(times[times.length - 1])).toBeLessThan(dateAt(addDays(TODAY, 7), 0).getTime());
  });

  it('opções de horário em meia em meia hora', () => {
    expect(MORNING_OPTIONS[0]).toBe('05:00');
    expect(MORNING_OPTIONS.at(-1)).toBe('11:00');
    expect(STREAK_OPTIONS).toContain('21:30');
    expect(STREAK_OPTIONS.at(-1)).toBe('23:30');
  });
});
