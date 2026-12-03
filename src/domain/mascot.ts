import { STREAK_THRESHOLD } from './game';
import type { DayStats } from './tracking';

/*
 * Tâmara, o feneco que acompanha o dia. O humor e a fala saem só do estado do
 * dia (tarefas, missões e horário), em ordem de prioridade.
 */

export const MASCOT_NAME = 'Tâmara';

export type MascotMood = 'feliz' | 'festa' | 'sono' | 'foco' | 'preocupado';

export interface MascotTask {
  title: string;
  startMin: number;
}

export interface MascotInput {
  /** Minutos desde a meia-noite do dia lógico (passa de 1440 depois da meia-noite). */
  minute: number;
  stats: DayStats;
  /** Tarefa de agora ainda não concluída. */
  current: MascotTask | null;
  /** Próxima tarefa de hoje. */
  next: MascotTask | null;
  /** Existe alguma rotina montada (mesmo que não tenha nada hoje). */
  hasRoutine: boolean;
  missions: { done: number; total: number };
  /** Hábitos de hoje. */
  habits: { done: number; total: number };
}

export interface MascotSay {
  mood: MascotMood;
  message: string;
}

const NIGHT = 21 * 60;
const LATE = 23 * 60;
const NOON = 12 * 60;

const hhmm = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Quantas tarefas ainda faltam para chegar aos 70% (0 se já chegou). */
export function tasksToThreshold(stats: DayStats): number {
  if (stats.effective <= 0) return 0;
  const have = stats.done + stats.partial * 0.5;
  return Math.max(0, Math.ceil(STREAK_THRESHOLD * stats.effective - have - 1e-9));
}

export function mascotSay(input: MascotInput): MascotSay {
  const { minute, stats, current, next, missions, habits } = input;
  const pending = stats.effective - stats.done - stats.partial;
  const missionsDone = missions.total > 0 && missions.done >= missions.total;

  if (stats.perfect) {
    return {
      mood: 'festa',
      message: stats.effective >= 3 ? 'Dia perfeito! Você fez tudo da rotina.' : 'Rotina de hoje completa. Mandou bem!',
    };
  }

  const need = tasksToThreshold(stats);
  if (minute >= NIGHT && need > 0) {
    if (need <= pending) {
      return { mood: 'preocupado', message: `Faltam ${plural(need, 'tarefa', 'tarefas')} para os 70% de hoje. Ainda dá!` };
    }
    return { mood: 'sono', message: 'Hoje não deu tudo, e tudo bem. Amanhã a gente recomeça.' };
  }

  if (missionsDone) return { mood: 'festa', message: 'Missões do dia cumpridas! Que ritmo.' };

  if (current) return { mood: 'foco', message: `Agora é ${current.title}. Que tal o modo foco?` };

  if (minute >= LATE) return { mood: 'sono', message: 'Já está tarde. Descanse bem, amanhã tem mais.' };

  if (stats.total === 0) {
    if (!input.hasRoutine) return { mood: 'feliz', message: 'Monte sua rotina e eu te acompanho pelo deserto.' };
    if (habits.total > habits.done) {
      return { mood: 'feliz', message: `Rotina de folga hoje. Ainda tem ${plural(habits.total - habits.done, 'hábito', 'hábitos')} para cumprir.` };
    }
    return { mood: 'feliz', message: 'Rotina de folga hoje. Aproveite o dia!' };
  }

  if (minute < NOON && stats.done + stats.partial === 0 && next) {
    return {
      mood: 'feliz',
      message: `Bom dia! Hoje são ${plural(stats.total, 'tarefa', 'tarefas')}. A próxima é ${next.title} às ${hhmm(next.startMin)}.`,
    };
  }

  if (need === 0 && stats.ratio !== null) {
    return {
      mood: 'feliz',
      message:
        pending > 0
          ? `Sequência garantida hoje! ${plural(pending, 'tarefa falta', 'tarefas faltam')} para o dia perfeito.`
          : 'Sequência garantida hoje!',
    };
  }

  if (next) return { mood: 'feliz', message: `Próxima parada: ${next.title} às ${hhmm(next.startMin)}.` };
  if (pending > 0) return { mood: 'preocupado', message: `Ainda dá para marcar ${plural(pending, 'tarefa', 'tarefas')} de hoje.` };
  return { mood: 'feliz', message: 'Dia tranquilo por aqui.' };
}
