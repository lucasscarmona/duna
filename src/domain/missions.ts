import { addDays, formatDuration } from '../lib/dates';
import { categoryName } from './constants';
import { habitCount, habitDone, habitsDoneOn, habitsOn } from './habits';
import { blocksOn } from './routine';
import { dayStats, makeLookup } from './tracking';
import type {
  AgendaItem,
  CategoryId,
  DayMissions,
  DunaData,
  FocusSession,
  Habit,
  HabitLog,
  ID,
  ISODate,
  LedgerEntry,
  Mission,
  MissionKind,
  RoutineBlock,
  TaskLog,
} from './types';

/*
 * Missões do dia: três desafios sorteados a partir do que a pessoa tem para
 * fazer naquele dia (rotina, hábitos, agenda e modo foco). O sorteio é guardado
 * e sincronizado, então a lista não muda no meio do dia. Cada missão rende
 * Âmbar; cumprir todas rende um bônus.
 */

export const MISSIONS_PER_DAY = 3;
export const MISSION_BONUS = { xp: 10, amber: 20 } as const;
/** Minutos de foco pedidos pela missão de foco. */
export const FOCUS_MISSION_MIN = 25;

const AMBER: Record<MissionKind, number> = {
  rotina: 15,
  setenta: 20,
  perfeito: 30,
  dificil: 15,
  categoria: 15,
  habitos: 20,
  habito: 10,
  agenda: 15,
  etapas: 15,
  foco: 15,
};

type Area = 'rotina' | 'habitos' | 'agenda' | 'foco';

const AREA: Record<MissionKind, Area> = {
  rotina: 'rotina',
  setenta: 'rotina',
  perfeito: 'rotina',
  dificil: 'rotina',
  categoria: 'rotina',
  habitos: 'habitos',
  habito: 'habitos',
  agenda: 'agenda',
  etapas: 'agenda',
  foco: 'foco',
};

/** Missões que pedem quase a mesma coisa: no máximo uma de cada grupo. */
const EXCLUSIVE: MissionKind[][] = [
  ['rotina', 'setenta', 'perfeito'],
  ['habitos', 'habito'],
];

export interface MissionContext {
  date: ISODate;
  /** Versões da rotina não excluídas. */
  blocks: RoutineBlock[];
  logs: Record<ID, TaskLog>;
  habits: Record<ID, Habit>;
  habitLogs: Record<ID, HabitLog>;
  agenda: Record<ID, AgendaItem>;
  ledger: Record<ID, LedgerEntry>;
  focus: Record<ID, FocusSession>;
}

export function missionContext(d: DunaData, date: ISODate): MissionContext {
  return {
    date,
    blocks: Object.values(d.blocks).filter((b) => !b.deletedAt),
    logs: d.logs,
    habits: d.habits,
    habitLogs: d.habitLogs,
    agenda: d.agenda,
    ledger: d.ledger,
    focus: d.focus,
  };
}

/* Sorteio com semente: o mesmo dia e os mesmos dados dão as mesmas missões. */

function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(list: T[], rnd: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function mission(kind: MissionKind, title: string, target: number, unit: Mission['unit'] = 'vezes', param: string | null = null): Mission {
  return { key: param ? `${kind}:${param}` : kind, kind, title, target, unit, amber: AMBER[kind], param };
}

/** Missões possíveis no dia, de acordo com o que a pessoa tem para fazer. */
export function missionCandidates(ctx: MissionContext, rnd: () => number = random(seedFrom(ctx.date))): Mission[] {
  const out: Mission[] = [];
  const scheduled = blocksOn(ctx.blocks, ctx.date);
  const n = scheduled.length;

  if (n >= 2) {
    const t = Math.min(3, n);
    out.push(mission('rotina', `Conclua ${t} tarefas da rotina`, t));
  }
  if (n >= 3) out.push(mission('setenta', 'Cumpra 70% da rotina de hoje', 70, '%'));
  if (n >= 3 && n <= 8) out.push(mission('perfeito', 'Faça um dia perfeito', 1));
  if (scheduled.some((b) => b.difficulty === 'dificil')) out.push(mission('dificil', 'Conclua uma tarefa difícil', 1));

  const minutes = new Map<CategoryId, number>();
  for (const b of scheduled) if (b.category !== 'outro') minutes.set(b.category, (minutes.get(b.category) ?? 0) + b.durationMin);
  const categories = [...minutes.entries()].filter(([, m]) => m >= 45).sort((a, b) => a[0].localeCompare(b[0]));
  if (categories.length) {
    const [cat, mins] = categories[Math.floor(rnd() * categories.length)];
    const t = Math.min(60, Math.floor(mins / 15) * 15);
    out.push(mission('categoria', `${formatDuration(t)} de ${categoryName(cat).toLowerCase()} na rotina`, t, 'min', cat));
  }

  const habits = habitsOn(ctx.habits, ctx.date);
  if (habits.length >= 2) out.push(mission('habitos', 'Cumpra todos os hábitos de hoje', habits.length));
  if (habits.length >= 1) {
    const h = habits[Math.floor(rnd() * habits.length)];
    out.push(mission('habito', `Cumpra o hábito “${h.title}”`, 1, 'vezes', h.id));
  }

  const limit = addDays(ctx.date, 14);
  const pending = Object.values(ctx.agenda).filter((i) => !i.deletedAt && !i.done);
  if (pending.some((i) => i.date === null || i.date <= limit)) out.push(mission('agenda', 'Conclua um item da agenda', 1));
  const subtasks = pending.reduce((sum, i) => sum + i.subtasks.filter((s) => !s.done).length, 0);
  if (subtasks >= 2) out.push(mission('etapas', 'Vença 2 etapas da agenda', 2));

  out.push(mission('foco', `Faça ${FOCUS_MISSION_MIN} min no modo foco`, FOCUS_MISSION_MIN, 'min'));
  return out;
}

/**
 * Sorteia as missões do dia: uma da rotina (quando há rotina), depois áreas
 * diferentes (hábitos, agenda, foco) e, se faltar, mais da mesma área.
 */
export function pickMissions(ctx: MissionContext): Mission[] {
  const rnd = random(seedFrom(`missoes:${ctx.date}`));
  const pool = shuffle(missionCandidates(ctx, rnd), rnd);
  const picked: Mission[] = [];
  const blocked = (m: Mission) =>
    picked.some((p) => p.key === m.key) ||
    EXCLUSIVE.some((group) => group.includes(m.kind) && picked.some((p) => group.includes(p.kind))) ||
    picked.filter((p) => AREA[p.kind] === AREA[m.kind]).length >= 2;
  const add = (m: Mission | undefined) => {
    if (m && picked.length < MISSIONS_PER_DAY && !blocked(m)) picked.push(m);
  };

  add(pool.find((m) => AREA[m.kind] === 'rotina'));
  for (const m of pool) if (!picked.some((p) => AREA[p.kind] === AREA[m.kind])) add(m);
  for (const m of pool) add(m);
  return picked;
}

/** Quanto da missão já foi feito no dia. */
export function missionProgress(m: Mission, ctx: MissionContext): number {
  const { date } = ctx;
  const dayLogs = () => Object.values(ctx.logs).filter((l) => !l.deletedAt && l.date === date);
  switch (m.kind) {
    case 'rotina':
      return dayStats(ctx.blocks, makeLookup(ctx.logs), date).done;
    case 'setenta': {
      const { ratio } = dayStats(ctx.blocks, makeLookup(ctx.logs), date);
      return Math.min(100, Math.floor((ratio ?? 0) * 100 + 1e-9));
    }
    case 'perfeito': {
      const s = dayStats(ctx.blocks, makeLookup(ctx.logs), date);
      return s.perfect && s.effective >= 3 ? 1 : 0;
    }
    case 'dificil':
      return dayLogs().filter((l) => l.status === 'done' && l.snapshot.difficulty === 'dificil').length;
    case 'categoria':
      return Math.floor(
        dayLogs()
          .filter((l) => l.snapshot.category === m.param)
          .reduce((sum, l) => sum + (l.status === 'done' ? l.snapshot.durationMin : l.status === 'partial' ? l.snapshot.durationMin / 2 : 0), 0),
      );
    case 'habitos':
      return habitsDoneOn(ctx.habits, ctx.habitLogs, date).done;
    case 'habito': {
      const h = m.param ? ctx.habits[m.param] : undefined;
      return h && !h.deletedAt && habitDone(h, habitCount(ctx.habitLogs, h.id, date)) ? 1 : 0;
    }
    case 'agenda':
      return Object.values(ctx.agenda).filter((i) => !i.deletedAt && i.done && i.doneDate === date).length;
    case 'etapas':
      return Object.values(ctx.ledger).filter((e) => !e.deletedAt && e.source === 'subtask' && e.date === date).length;
    case 'foco':
      return Object.values(ctx.focus).reduce((sum, s) => (!s.deletedAt && s.date === date ? sum + s.minutes : sum), 0);
  }
}

export interface MissionState {
  mission: Mission;
  progress: number;
  done: boolean;
}

export function missionStates(day: DayMissions | undefined, ctx: MissionContext): MissionState[] {
  if (!day || day.deletedAt) return [];
  return day.missions.map((m) => {
    const progress = missionProgress(m, ctx);
    return { mission: m, progress, done: progress >= m.target };
  });
}

/** Id da missão no extrato (cada missão só rende uma vez). */
export const missionSourceId = (date: ISODate, key: string) => `${date}:${key}`;
