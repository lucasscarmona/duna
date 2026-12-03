import { ATTRIBUTES, CATEGORIES, type Attribute } from './constants';
import { ledgerId } from './game';
import type { CategoryId, DunaData, LedgerEntry } from './types';

export type AchievementGroup = 'constancia' | 'tarefas' | 'agenda' | 'horas' | 'jornada';
export type AchievementTier = 'bronze' | 'prata' | 'ouro';

export const ACHIEVEMENT_GROUPS: { id: AchievementGroup; name: string }[] = [
  { id: 'constancia', name: 'Constância' },
  { id: 'tarefas', name: 'Tarefas' },
  { id: 'agenda', name: 'Agenda' },
  { id: 'horas', name: 'Horas dedicadas' },
  { id: 'jornada', name: 'Jornada' },
];

/** Números da pessoa usados para conferir as conquistas. */
export interface AchievementStats {
  bestStreak: number;
  tasksDone: number;
  perfectDays: number;
  examsDone: number;
  bosses: number;
  agendaDone: number;
  /** Horas concluídas por categoria (parcial vale metade). */
  hoursByCategory: Record<CategoryId, number>;
  /** Atributos com pelo menos BALANCE_MIN_XP. */
  balancedAttributes: number;
  notes: number;
  purchases: number;
  rewardsRedeemed: number;
  shieldSaves: number;
  missionsDone: number;
  habitsDone: number;
  /** Horas no modo foco. */
  focusHours: number;
}

export type AchievementIcon =
  | 'flame'
  | 'check'
  | 'sun'
  | 'graduation'
  | 'swords'
  | 'calendar'
  | 'book'
  | 'heart'
  | 'briefcase'
  | 'scale'
  | 'notebook'
  | 'bag'
  | 'gift'
  | 'shield'
  | 'target'
  | 'repeat'
  | 'timer';

export interface Achievement {
  id: string;
  group: AchievementGroup;
  tier: AchievementTier;
  icon: AchievementIcon;
  name: string;
  description: string;
  target: number;
  /** Âmbar ganho ao desbloquear. */
  amber: number;
  /** Unidade do progresso (ex.: "h"). */
  unit?: string;
  value: (s: AchievementStats) => number;
}

/** XP mínimo em cada atributo para a conquista "Vida equilibrada". */
export const BALANCE_MIN_XP = 30;

export const ACHIEVEMENTS: Achievement[] = [
  // Constância
  { id: 'sequencia-3', group: 'constancia', tier: 'bronze', icon: 'flame', name: 'Pegando o ritmo', description: '3 dias seguidos na sequência', target: 3, amber: 20, value: (s) => s.bestStreak },
  { id: 'sequencia-7', group: 'constancia', tier: 'prata', icon: 'flame', name: 'Semana firme', description: '7 dias seguidos na sequência', target: 7, amber: 50, value: (s) => s.bestStreak },
  { id: 'sequencia-30', group: 'constancia', tier: 'ouro', icon: 'flame', name: 'Mês de ouro', description: '30 dias seguidos na sequência', target: 30, amber: 150, value: (s) => s.bestStreak },
  { id: 'sequencia-100', group: 'constancia', tier: 'ouro', icon: 'flame', name: 'Cem dias', description: '100 dias seguidos na sequência', target: 100, amber: 400, value: (s) => s.bestStreak },
  { id: 'perfeito-1', group: 'constancia', tier: 'bronze', icon: 'sun', name: 'Dia perfeito', description: 'Todas as tarefas de um dia (mínimo de 3)', target: 1, amber: 15, value: (s) => s.perfectDays },
  { id: 'perfeito-10', group: 'constancia', tier: 'prata', icon: 'sun', name: 'Dez dias perfeitos', description: '10 dias perfeitos', target: 10, amber: 80, value: (s) => s.perfectDays },
  { id: 'perfeito-50', group: 'constancia', tier: 'ouro', icon: 'sun', name: 'Cinquenta dias perfeitos', description: '50 dias perfeitos', target: 50, amber: 250, value: (s) => s.perfectDays },
  { id: 'escudo-1', group: 'constancia', tier: 'bronze', icon: 'shield', name: 'Salvo pelo escudo', description: 'Um escudo segurou sua sequência', target: 1, amber: 20, value: (s) => s.shieldSaves },
  { id: 'habitos-30', group: 'constancia', tier: 'bronze', icon: 'repeat', name: 'Bons hábitos', description: '30 hábitos cumpridos', target: 30, amber: 30, value: (s) => s.habitsDone },
  { id: 'habitos-300', group: 'constancia', tier: 'prata', icon: 'repeat', name: 'Hábito de ferro', description: '300 hábitos cumpridos', target: 300, amber: 120, value: (s) => s.habitsDone },

  // Tarefas
  { id: 'tarefas-1', group: 'tarefas', tier: 'bronze', icon: 'check', name: 'Primeiro passo', description: 'Conclua sua primeira tarefa', target: 1, amber: 10, value: (s) => s.tasksDone },
  { id: 'tarefas-100', group: 'tarefas', tier: 'prata', icon: 'check', name: 'Cem tarefas', description: '100 tarefas concluídas', target: 100, amber: 80, value: (s) => s.tasksDone },
  { id: 'tarefas-500', group: 'tarefas', tier: 'ouro', icon: 'check', name: 'Quinhentas tarefas', description: '500 tarefas concluídas', target: 500, amber: 200, value: (s) => s.tasksDone },
  { id: 'tarefas-1000', group: 'tarefas', tier: 'ouro', icon: 'check', name: 'Mil tarefas', description: '1.000 tarefas concluídas', target: 1000, amber: 400, value: (s) => s.tasksDone },
  { id: 'equilibrio', group: 'tarefas', tier: 'prata', icon: 'scale', name: 'Vida equilibrada', description: `Pelo menos ${BALANCE_MIN_XP} XP em cada um dos 6 atributos`, target: ATTRIBUTES.length, amber: 60, value: (s) => s.balancedAttributes },

  // Agenda
  { id: 'prova-1', group: 'agenda', tier: 'bronze', icon: 'graduation', name: 'Prova vencida', description: 'Conclua sua primeira prova na agenda', target: 1, amber: 30, value: (s) => s.examsDone },
  { id: 'chefao-1', group: 'agenda', tier: 'bronze', icon: 'swords', name: 'Caçador de chefões', description: 'Vença todas as etapas de um item da agenda no prazo', target: 1, amber: 30, value: (s) => s.bosses },
  { id: 'chefao-10', group: 'agenda', tier: 'ouro', icon: 'swords', name: 'Terror dos chefões', description: '10 chefões derrotados', target: 10, amber: 150, value: (s) => s.bosses },
  { id: 'agenda-25', group: 'agenda', tier: 'prata', icon: 'calendar', name: 'Agenda em dia', description: '25 itens da agenda concluídos', target: 25, amber: 60, value: (s) => s.agendaDone },

  // Horas
  { id: 'estudo-50', group: 'horas', tier: 'prata', icon: 'book', name: 'Estudioso', description: '50 horas de estudo', target: 50, amber: 120, unit: 'h', value: (s) => s.hoursByCategory.estudo },
  { id: 'trabalho-100', group: 'horas', tier: 'prata', icon: 'briefcase', name: 'Mãos à obra', description: '100 horas de trabalho', target: 100, amber: 150, unit: 'h', value: (s) => s.hoursByCategory.trabalho },
  { id: 'saude-30', group: 'horas', tier: 'prata', icon: 'heart', name: 'Corpo em movimento', description: '30 horas de saúde', target: 30, amber: 100, unit: 'h', value: (s) => s.hoursByCategory.saude },
  { id: 'foco-10', group: 'horas', tier: 'prata', icon: 'timer', name: 'Mente afiada', description: '10 horas no modo foco', target: 10, amber: 100, unit: 'h', value: (s) => s.focusHours },

  // Jornada
  { id: 'notas-10', group: 'jornada', tier: 'bronze', icon: 'notebook', name: 'Caderno cheio', description: '10 notas guardadas', target: 10, amber: 30, value: (s) => s.notes },
  { id: 'loja-1', group: 'jornada', tier: 'bronze', icon: 'bag', name: 'Estilo próprio', description: 'Compre seu primeiro item na loja', target: 1, amber: 15, value: (s) => s.purchases },
  { id: 'recompensa-1', group: 'jornada', tier: 'bronze', icon: 'gift', name: 'Recompensa merecida', description: 'Resgate uma recompensa pessoal', target: 1, amber: 15, value: (s) => s.rewardsRedeemed },
  { id: 'missoes-10', group: 'jornada', tier: 'bronze', icon: 'target', name: 'Em missão', description: '10 missões do dia cumpridas', target: 10, amber: 30, value: (s) => s.missionsDone },
  { id: 'missoes-100', group: 'jornada', tier: 'ouro', icon: 'target', name: 'Mestre das missões', description: '100 missões do dia cumpridas', target: 100, amber: 200, value: (s) => s.missionsDone },
];

export function achievementLedgerId(id: string): string {
  return ledgerId('conquista', id);
}

export function emptyHours(): Record<CategoryId, number> {
  return Object.fromEntries(CATEGORIES.map((c) => [c.id, 0])) as Record<CategoryId, number>;
}

export function achievementStats(
  data: Pick<DunaData, 'logs' | 'ledger' | 'agenda' | 'notes'> & Partial<Pick<DunaData, 'focus'>>,
  streak: { best: number; protectedDays: number },
): AchievementStats {
  const minutes = emptyHours();
  let tasksDone = 0;
  for (const log of Object.values(data.logs)) {
    if (log.deletedAt) continue;
    if (log.status === 'done') tasksDone++;
    const factor = log.status === 'done' ? 1 : log.status === 'partial' ? 0.5 : 0;
    minutes[log.snapshot.category] += log.snapshot.durationMin * factor;
  }
  const hoursByCategory = emptyHours();
  for (const c of CATEGORIES) hoursByCategory[c.id] = Math.floor(minutes[c.id] / 60);

  const count: Partial<Record<LedgerEntry['source'], number>> = {};
  const byAttr = new Map<Attribute, number>();
  for (const e of Object.values(data.ledger)) {
    if (e.deletedAt) continue;
    count[e.source] = (count[e.source] ?? 0) + 1;
    const attr = e.category ? CATEGORIES.find((c) => c.id === e.category)?.attribute : null;
    if (attr) byAttr.set(attr, (byAttr.get(attr) ?? 0) + e.xp);
  }

  let examsDone = 0;
  let agendaDone = 0;
  for (const it of Object.values(data.agenda)) {
    if (it.deletedAt || !it.done) continue;
    agendaDone++;
    if (it.type === 'prova') examsDone++;
  }

  return {
    bestStreak: streak.best,
    tasksDone,
    perfectDays: count['day-bonus'] ?? 0,
    examsDone,
    bosses: count.boss ?? 0,
    agendaDone,
    hoursByCategory,
    balancedAttributes: ATTRIBUTES.filter((a) => (byAttr.get(a) ?? 0) >= BALANCE_MIN_XP).length,
    notes: Object.values(data.notes).filter((n) => !n.deletedAt && !n.trashedAt).length,
    purchases: count.loja ?? 0,
    rewardsRedeemed: count.recompensa ?? 0,
    shieldSaves: streak.protectedDays,
    missionsDone: count.missao ?? 0,
    habitsDone: count.habito ?? 0,
    focusHours: Math.floor(Object.values(data.focus ?? {}).reduce((sum, f) => (f.deletedAt ? sum : sum + f.minutes), 0) / 60),
  };
}

export interface AchievementState {
  achievement: Achievement;
  value: number;
  unlocked: boolean;
  /** Quando foi desbloqueada (createdAt da linha do extrato). */
  unlockedAt: string | null;
}

/** Uma conquista desbloqueada nunca se perde, mesmo que o número caia depois. */
export function achievementStates(stats: AchievementStats, ledger: Record<string, LedgerEntry>): AchievementState[] {
  return ACHIEVEMENTS.map((a) => {
    const entry = ledger[achievementLedgerId(a.id)];
    const value = a.value(stats);
    const recorded = Boolean(entry && !entry.deletedAt);
    return {
      achievement: a,
      value,
      unlocked: recorded || value >= a.target,
      unlockedAt: recorded ? entry.createdAt : null,
    };
  });
}

/** Conquistas alcançadas que ainda não estão no extrato. */
export function pendingAchievements(stats: AchievementStats, ledger: Record<string, LedgerEntry>): Achievement[] {
  return ACHIEVEMENTS.filter((a) => a.value(stats) >= a.target && !ledger[achievementLedgerId(a.id)]);
}
