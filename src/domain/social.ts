import { addDays, diffDays, formatDuration, startOfWeek } from '../lib/dates';
import { blocksOn } from './routine';
import { makeLookup } from './tracking';
import type { CharacterLook, DunaData, ISODate } from './types';

/*
 * Duna social: amigos, ranking semanal por constância e desafios em grupo.
 *
 * O ranking compara constância, não volume: a porcentagem da rotina cumprida na
 * semana (parcial e pulada com motivo valem meio). Assim, quem tem 3
 * tarefas por dia e faz todas fica à frente de quem tem 10 e faz metade.
 */

/** Dias que o app manda (cobre a semana passada e desafios de até 31 dias). */
export const SOCIAL_DAYS = 35;
/** Desafio em grupo cumprido: cada participante ganha isto uma vez. */
export const CHALLENGE_REWARD = { amber: 60, xp: 20 } as const;
export const SOCIAL_NAME_MAX = 20;
export const CHALLENGE_TITLE_MAX = 40;
export const CHALLENGE_MAX_INVITES = 9;

/* ------------------------------------------------------------------ */
/* Código de amigo e convite                                           */
/* ------------------------------------------------------------------ */

/** 8 letras e números, sem os que se confundem (I, O, 0 e 1). */
export const FRIEND_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

/** Aceita o que a pessoa digitar: minúsculas, espaços e hífen. */
export function normalizeFriendCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function isFriendCode(input: string): boolean {
  return FRIEND_CODE_RE.test(normalizeFriendCode(input));
}

/** ABCD-EFGH: mais fácil de ler e ditar. */
export function formatFriendCode(code: string): string {
  const c = normalizeFriendCode(code);
  return c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c;
}

/** Link que abre o Duna direto no pedido de amizade. */
export function inviteUrl(code: string, siteUrl: string): string {
  return `${siteUrl.replace(/#.*$/, '').replace(/\/?$/, '/')}#/amigos?codigo=${normalizeFriendCode(code)}`;
}

/** Código de um link de convite (ou null). Aceita o endereço inteiro ou só o trecho depois do #. */
export function codeFromInvite(urlOrHash: string): string | null {
  const m = /[?&]codigo=([A-Za-z0-9-]+)/.exec(urlOrHash);
  if (!m) return null;
  const code = normalizeFriendCode(m[1]);
  return FRIEND_CODE_RE.test(code) ? code : null;
}

/* ------------------------------------------------------------------ */
/* O que o app publica                                                 */
/* ------------------------------------------------------------------ */

/** A semana do ranking é a mesma para todos os amigos: de segunda a domingo. */
export function rankingWeek(today: ISODate): ISODate {
  return startOfWeek(today, 1);
}

/** Resumo de um dia, só com números (é o que os amigos podem ver). */
export interface SocialDay {
  dia: ISODate;
  /** Tarefas que contavam. Hoje, só as que já começaram ou já foram marcadas. */
  previstas: number;
  /** Quanto foi cumprido (parcial vale meio). */
  feitas: number;
  /** Tarefas feitas por inteiro. */
  tarefas: number;
  foco_min: number;
  habitos: number;
}

/**
 * Os últimos dias, de hoje para trás. Hoje não pesa contra ninguém: as tarefas
 * que ainda não começaram ficam de fora até a hora delas.
 */
export function socialDays(
  d: Pick<DunaData, 'blocks' | 'logs' | 'focus' | 'habits' | 'habitLogs'>,
  today: ISODate,
  nowMinute: number,
  count = SOCIAL_DAYS,
): SocialDay[] {
  const blocks = Object.values(d.blocks).filter((b) => !b.deletedAt);
  const lookup = makeLookup(d.logs);
  const from = addDays(today, -(count - 1));
  const inRange = (date: ISODate) => date >= from && date <= today;

  const focus = new Map<ISODate, number>();
  for (const f of Object.values(d.focus)) {
    if (!f.deletedAt && inRange(f.date)) focus.set(f.date, (focus.get(f.date) ?? 0) + f.minutes);
  }
  const habits = new Map<ISODate, number>();
  for (const l of Object.values(d.habitLogs)) {
    const h = d.habits[l.habitId];
    if (!l.deletedAt && h && !h.deletedAt && inRange(l.date) && l.count >= h.target) habits.set(l.date, (habits.get(l.date) ?? 0) + 1);
  }

  const out: SocialDay[] = [];
  for (let date = today; date >= from; date = addDays(date, -1)) {
    let previstas = 0;
    let feitas = 0;
    let tarefas = 0;
    for (const b of blocksOn(blocks, date)) {
      const log = lookup(b.seriesId, date);
      if (date === today && !log && b.startMin > nowMinute) continue;
      previstas++;
      if (log?.status === 'done') {
        feitas += 1;
        tarefas++;
      } else if (log?.status === 'partial' || log?.status === 'skipped') {
        // Pulada com motivo vale meio no ranking: não derruba a pessoa, mas também
        // não dá para pular as difíceis e ficar com 100%. (Na sequência pessoal, não conta.)
        feitas += 0.5;
      }
    }
    out.push({
      dia: date,
      previstas: Math.min(previstas, 200),
      feitas: Math.min(feitas, 200),
      tarefas: Math.min(tarefas, 200),
      foco_min: Math.min(Math.round(focus.get(date) ?? 0), 1440),
      habitos: Math.min(habits.get(date) ?? 0, 500),
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* O que volta do servidor                                             */
/* ------------------------------------------------------------------ */

/** O que um amigo vê de outra pessoa. */
export interface SocialCard {
  codigo: string;
  nome: string;
  visual: Partial<CharacterLook>;
  nivel: number;
  sequencia?: number;
}

export interface RankingEntry extends SocialCard {
  eu: boolean;
  previstas: number;
  feitas: number;
  /** Dias com rotina na semana. */
  dias: number;
  /** Dias com pelo menos 70%. */
  bons: number;
}

export interface FriendRequest extends SocialCard {
  em: string;
}

export type ChallengeType = 'dias_bons' | 'tarefas' | 'foco' | 'habitos';

export interface ChallengeMember extends SocialCard {
  eu: boolean;
  aceito: boolean;
  valor: number;
}

export interface Challenge {
  id: string;
  titulo: string;
  tipo: ChallengeType;
  meta: number;
  inicio: ISODate;
  fim: ISODate;
  /** Nome de quem criou (null se a pessoa saiu do social). */
  criador: string | null;
  /** Eu já aceitei? */
  aceito: boolean;
  membros: ChallengeMember[];
}

/** Pessoa que eu bloqueei (nome e visual somem se ela saiu do social). */
export interface BlockedPerson {
  id: number;
  nome: string | null;
  visual: Partial<CharacterLook> | null;
  em: string;
}

export interface SocialState {
  perfil: SocialCard | null;
  semana?: ISODate;
  ranking?: RankingEntry[];
  recebidos?: FriendRequest[];
  enviados?: FriendRequest[];
  desafios?: Challenge[];
  bloqueados?: BlockedPerson[];
}

/* ------------------------------------------------------------------ */
/* Ranking                                                             */
/* ------------------------------------------------------------------ */

export interface RankedEntry extends RankingEntry {
  /** Fração da rotina cumprida na semana (null sem rotina). */
  pct: number | null;
  /** Posição (empates dividem a posição); null para quem não teve rotina. */
  position: number | null;
}

const byName = (a: SocialCard, b: SocialCard) => a.nome.localeCompare(b.nome, 'pt-BR');

/**
 * Ordem: porcentagem da semana, depois dias bons, depois sequência. Quem não
 * teve rotina na semana fica no fim, sem posição.
 */
export function rankEntries(list: RankingEntry[]): RankedEntry[] {
  const withPct = list.map((e) => ({ ...e, pct: e.previstas > 0 ? Math.min(1, e.feitas / e.previstas) : null, position: null as number | null }));
  const active = withPct.filter((e) => e.pct !== null);
  const idle = withPct.filter((e) => e.pct === null).sort(byName);
  // Arredonda a 0,1 ponto para "66,7%" e "66,67%" empatarem.
  const score = (e: RankedEntry) => Math.round((e.pct ?? 0) * 1000);
  active.sort(
    (a, b) => score(b) - score(a) || b.bons - a.bons || (b.sequencia ?? 0) - (a.sequencia ?? 0) || byName(a, b),
  );
  active.forEach((e, i) => {
    const prev = active[i - 1];
    const tie = prev && score(prev) === score(e) && prev.bons === e.bons && (prev.sequencia ?? 0) === (e.sequencia ?? 0);
    e.position = tie ? prev.position : i + 1;
  });
  return [...active, ...idle];
}

/* ------------------------------------------------------------------ */
/* Desafios                                                            */
/* ------------------------------------------------------------------ */

export interface ChallengeTypeInfo {
  id: ChallengeType;
  name: string;
  description: string;
  /** Título sugerido. */
  title: string;
  /** Quanto cada pessoa costuma somar por dia (base da meta sugerida). */
  perPersonDay: number;
  /** Arredondamento da meta. */
  step: number;
}

export const CHALLENGE_TYPES: ChallengeTypeInfo[] = [
  {
    id: 'dias_bons',
    name: 'Dias de 70%',
    description: 'Somem os dias em que cada um cumpriu pelo menos 70% da rotina.',
    title: 'Semana constante',
    perPersonDay: 0.6,
    step: 1,
  },
  {
    id: 'tarefas',
    name: 'Tarefas feitas',
    description: 'Somem as tarefas da rotina feitas por inteiro.',
    title: 'Mutirão de tarefas',
    perPersonDay: 3,
    step: 5,
  },
  {
    id: 'foco',
    name: 'Horas de foco',
    description: 'Somem o tempo no modo foco.',
    title: 'Foco em grupo',
    perPersonDay: 30,
    step: 30,
  },
  {
    id: 'habitos',
    name: 'Hábitos cumpridos',
    description: 'Somem os hábitos cumpridos (cada hábito conta uma vez por dia).',
    title: 'Hábitos juntos',
    perPersonDay: 2,
    step: 5,
  },
];

export function challengeType(id: ChallengeType): ChallengeTypeInfo {
  return CHALLENGE_TYPES.find((t) => t.id === id) ?? CHALLENGE_TYPES[0];
}

/** Meta sugerida: um pouco abaixo do que o grupo costuma fazer, para dar para cumprir. */
export function suggestGoal(type: ChallengeType, people: number, days: number): number {
  const t = challengeType(type);
  const raw = t.perPersonDay * Math.max(1, people) * Math.max(1, days);
  return Math.max(t.step, Math.round(raw / t.step) * t.step);
}

/** Valor com a unidade: "12 dias bons", "3h30", "1 tarefa". */
export function formatChallengeValue(type: ChallengeType, value: number): string {
  const n = Math.round(value);
  if (type === 'foco') return n === 0 ? '0 min' : formatDuration(n);
  const units: Record<Exclude<ChallengeType, 'foco'>, [string, string]> = {
    dias_bons: ['dia bom', 'dias bons'],
    tarefas: ['tarefa', 'tarefas'],
    habitos: ['hábito', 'hábitos'],
  };
  const [one, many] = units[type];
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;
}

/** Soma de quem aceitou. */
export function challengeTotal(c: Challenge): number {
  return c.membros.reduce((sum, m) => sum + (m.aceito ? m.valor : 0), 0);
}

export type ChallengeState = 'convite' | 'em-breve' | 'andamento' | 'concluido' | 'encerrado';

export function challengeState(c: Challenge, today: ISODate): ChallengeState {
  if (!c.aceito) return 'convite';
  if (challengeTotal(c) >= c.meta) return 'concluido';
  if (today < c.inicio) return 'em-breve';
  if (today > c.fim) return 'encerrado';
  return 'andamento';
}

/** Dias que faltam, contando hoje (0 depois do fim). */
export function challengeDaysLeft(c: Challenge, today: ISODate): number {
  if (today > c.fim) return 0;
  const from = today < c.inicio ? c.inicio : today;
  return diffDays(from, c.fim) + 1;
}

/** Desafios cumpridos que ainda não renderam a recompensa neste aparelho. */
export function challengesToReward(list: Challenge[], rewarded: (id: string) => boolean): Challenge[] {
  return list.filter((c) => c.aceito && challengeTotal(c) >= c.meta && !rewarded(c.id));
}
