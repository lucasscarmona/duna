/** Identificador de registro (UUID ou chave determinística). */
export type ID = string;
/** Data local no formato AAAA-MM-DD. */
export type ISODate = string;
/** Data e hora em ISO 8601 (UTC). */
export type ISODateTime = string;
/** Dia da semana ISO: 1 = segunda … 7 = domingo. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

/** Campos comuns a tudo que um dia será sincronizado com a nuvem. */
export interface Syncable {
  id: ID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  /** Exclusão lógica: o registro some da interface, mas o histórico fica coerente. */
  deletedAt: ISODateTime | null;
}

export type Difficulty = 'leve' | 'normal' | 'dificil';
export type CategoryId = 'estudo' | 'trabalho' | 'saude' | 'casa' | 'lazer' | 'social' | 'descanso' | 'outro';
export type TaskColorId =
  | 'canion'
  | 'poente'
  | 'ouro'
  | 'oliva'
  | 'palmeira'
  | 'oasis'
  | 'miragem'
  | 'ceu'
  | 'anil'
  | 'crepusculo'
  | 'cacto'
  | 'rosa'
  | 'pedra'
  | 'duna';

/** Lembretes no celular e no computador (valem para todos os aparelhos da conta). */
export interface ReminderPrefs {
  /** Minutos antes de cada tarefa e compromisso com horário (null = desligado). */
  taskLead: number | null;
  /** Resumo do dia, "HH:MM" (null = desligado). */
  morning: string | null;
  /** Aviso quando o dia ainda está abaixo de 70%, "HH:MM" (null = desligado). */
  streak: string | null;
}

/** Modo foco: duração de cada ciclo e da pausa, em minutos. */
export interface FocusPrefs {
  focusMin: number;
  breakMin: number;
}

export interface Settings {
  displayName: string;
  /** Hora (0–6) em que o dia "vira". Antes dela, ainda vale o dia anterior. */
  dayStartHour: number;
  /** 1 = semana começa na segunda, 0 = no domingo. */
  weekStartsOn: 0 | 1;
  gridStartHour: number;
  gridEndHour: number;
  snapMinutes: 5 | 10 | 15 | 30;
  reduceMotion: boolean;
  onboarded: boolean;
  reminders: ReminderPrefs;
  focus: FocusPrefs;
  updatedAt: ISODateTime;
}

export type HairStyle = 'curto' | 'longo' | 'turbante';

export interface CharacterLook {
  skin: number;
  hairStyle: HairStyle;
  hairColor: number;
  tunic: number;
  scarf: number;
  /** Itens da loja em uso (id do item ou null). */
  hat: string | null;
  accessory: string | null;
  pet: string | null;
  scene: string | null;
}

export interface Character {
  name: string;
  look: CharacterLook;
  updatedAt: ISODateTime;
}

export interface Routine extends Syncable {
  name: string;
  active: boolean;
}

/**
 * Uma versão de um bloco da rotina. Editar um bloco que já tem passado fecha a
 * versão antiga (validTo = ontem) e abre outra a partir de hoje, com o mesmo
 * seriesId. Assim o histórico das semanas anteriores nunca muda.
 */
export interface RoutineBlock extends Syncable {
  routineId: ID;
  seriesId: ID;
  title: string;
  icon: string;
  color: TaskColorId;
  category: CategoryId;
  difficulty: Difficulty;
  days: Weekday[];
  /** Minutos desde 00:00 (0–1439). */
  startMin: number;
  /** Duração em minutos (pode passar da meia-noite). */
  durationMin: number;
  validFrom: ISODate;
  /** Último dia em que esta versão vale (inclusivo). null = sem fim. */
  validTo: ISODate | null;
  notes: string;
}

export type LogStatus = 'done' | 'partial' | 'skipped';

export interface TaskSnapshot {
  title: string;
  icon: string;
  color: TaskColorId;
  category: CategoryId;
  difficulty: Difficulty;
  startMin: number;
  durationMin: number;
}

/** Registro de uma tarefa da rotina num dia. id = `log:{seriesId}:{date}`. */
export interface TaskLog extends Syncable {
  seriesId: ID;
  blockId: ID;
  date: ISODate;
  status: LogStatus;
  xp: number;
  amber: number;
  snapshot: TaskSnapshot;
}

export type LedgerSource =
  | 'task'
  | 'day-bonus'
  | 'agenda'
  | 'subtask'
  | 'boss'
  /** Item da loja (sourceId = id do item: cada item só se compra uma vez). */
  | 'loja'
  /** Escudo da sequência comprado (sourceId aleatório). */
  | 'escudo'
  /** Recompensa pessoal resgatada (sourceId aleatório). */
  | 'recompensa'
  /** Conquista desbloqueada (sourceId = id da conquista). */
  | 'conquista'
  /** Hábito cumprido num dia (sourceId = `{habitId}:{data}`). */
  | 'habito'
  /** Missão do dia cumprida (sourceId = `{data}:{chave}`). */
  | 'missao'
  /** As missões do dia todas cumpridas (sourceId = data). */
  | 'missoes'
  /** Sessão do modo foco completa (sourceId = id da sessão). */
  | 'foco'
  /** Desafio em grupo cumprido (sourceId = id do desafio no servidor). */
  | 'desafio';

/**
 * Linha do extrato de XP e Âmbar. id = `xp:{source}:{sourceId}`.
 * Compras entram com Âmbar negativo e 0 XP.
 */
export interface LedgerEntry extends Syncable {
  source: LedgerSource;
  sourceId: string;
  date: ISODate;
  xp: number;
  amber: number;
  label: string;
  category: CategoryId | null;
}

export type AgendaType = 'compromisso' | 'prova' | 'projeto' | 'entrega' | 'lembrete';
export type Priority = 1 | 2 | 3 | 4;

export interface Subtask {
  id: ID;
  title: string;
  done: boolean;
}

export interface AgendaItem extends Syncable {
  type: AgendaType;
  title: string;
  date: ISODate | null;
  /** HH:MM ou null para o dia todo. */
  time: string | null;
  priority: Priority;
  notes: string;
  subtasks: Subtask[];
  done: boolean;
  doneAt: ISODateTime | null;
  /** Dia (lógico) em que foi concluído; usado para o XP. */
  doneDate: ISODate | null;
}

/** Conteúdo do editor (JSON do TipTap). */
export interface NoteDoc {
  type: string;
  attrs?: Record<string, unknown>;
  content?: NoteDoc[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface Note extends Syncable {
  title: string;
  content: NoteDoc | null;
  /** Texto puro, para busca e prévia. */
  text: string;
  color: TaskColorId;
  emoji: string;
  tags: string[];
  pinned: boolean;
  /** Na lixeira desde (restaurável por 30 dias). */
  trashedAt: ISODateTime | null;
}

/** Recompensa que a própria pessoa cria e troca por Âmbar (ex.: 1 episódio de série). */
export interface Reward extends Syncable {
  title: string;
  emoji: string;
  price: number;
}

/** Hábito sem horário (ex.: beber água 8 vezes, ler, alongar). */
export interface Habit extends Syncable {
  title: string;
  icon: string;
  color: TaskColorId;
  category: CategoryId;
  /** Quantas vezes por dia (1 = só marcar). */
  target: number;
  days: Weekday[];
  /** Primeiro dia (lógico) em que o hábito vale. */
  since: ISODate;
}

/** Quanto de um hábito foi feito num dia. id = `{habitId}:{data}`. */
export interface HabitLog extends Syncable {
  habitId: ID;
  date: ISODate;
  count: number;
}

export type MissionKind =
  | 'rotina'
  | 'setenta'
  | 'perfeito'
  | 'dificil'
  | 'categoria'
  | 'habitos'
  | 'habito'
  | 'agenda'
  | 'etapas'
  | 'foco';

export interface Mission {
  /** Única no dia (ex.: "categoria:estudo"). */
  key: string;
  kind: MissionKind;
  title: string;
  target: number;
  /** Como mostrar o progresso: contagem, porcentagem ou minutos. */
  unit: 'vezes' | '%' | 'min';
  amber: number;
  /** Categoria (missão de categoria) ou id do hábito (missão de um hábito). */
  param: string | null;
}

/** As missões sorteadas para um dia. id = data. */
export interface DayMissions extends Syncable {
  date: ISODate;
  missions: Mission[];
}

/** Uma sessão do modo foco. */
export interface FocusSession extends Syncable {
  /** Dia (lógico) da sessão. */
  date: ISODate;
  startedAt: ISODateTime;
  minutes: number;
  /** Tarefa da rotina (seriesId) ou null no foco livre. */
  seriesId: ID | null;
  title: string;
  /** Chegou ao fim do tempo combinado. */
  completed: boolean;
}

export interface DunaData {
  version: number;
  settings: Settings;
  character: Character;
  routines: Record<ID, Routine>;
  blocks: Record<ID, RoutineBlock>;
  logs: Record<ID, TaskLog>;
  ledger: Record<ID, LedgerEntry>;
  agenda: Record<ID, AgendaItem>;
  notes: Record<ID, Note>;
  rewards: Record<ID, Reward>;
  habits: Record<ID, Habit>;
  habitLogs: Record<ID, HabitLog>;
  /** Missões por dia (chave = data). */
  missions: Record<ISODate, DayMissions>;
  focus: Record<ID, FocusSession>;
}
