import type { AgendaType, CategoryId, Difficulty, Priority, TaskColorId } from './types';

export interface TaskColor {
  id: TaskColorId;
  name: string;
  hex: string;
}

/** Paleta curada para as tarefas: todas legíveis sobre o fundo escuro. */
export const TASK_COLORS: TaskColor[] = [
  { id: 'canion', name: 'Cânion', hex: '#E0645A' },
  { id: 'poente', name: 'Poente', hex: '#E7833F' },
  { id: 'ouro', name: 'Ouro', hex: '#E9B85C' },
  { id: 'oliva', name: 'Oliva', hex: '#B8BF5E' },
  { id: 'palmeira', name: 'Palmeira', hex: '#5CC27E' },
  { id: 'oasis', name: 'Oásis', hex: '#3BB9A1' },
  { id: 'miragem', name: 'Miragem', hex: '#4CB8D6' },
  { id: 'ceu', name: 'Céu', hex: '#5E9BEA' },
  { id: 'anil', name: 'Anil', hex: '#7C83F0' },
  { id: 'crepusculo', name: 'Crepúsculo', hex: '#A685EC' },
  { id: 'cacto', name: 'Cacto em flor', hex: '#D67AC8' },
  { id: 'rosa', name: 'Rosa do deserto', hex: '#E8799F' },
  { id: 'pedra', name: 'Pedra', hex: '#9AA0AE' },
  { id: 'duna', name: 'Duna clara', hex: '#E8DCC4' },
];

const COLOR_BY_ID = new Map(TASK_COLORS.map((c) => [c.id, c]));

export function colorHex(id: TaskColorId | string): string {
  return COLOR_BY_ID.get(id as TaskColorId)?.hex ?? '#9AA0AE';
}

export function colorName(id: TaskColorId | string): string {
  return COLOR_BY_ID.get(id as TaskColorId)?.name ?? 'Pedra';
}

export interface Category {
  id: CategoryId;
  name: string;
  /** Atributo do personagem que esta categoria alimenta. */
  attribute: Attribute | null;
}

export type Attribute = 'Sabedoria' | 'Foco' | 'Vigor' | 'Ordem' | 'Espírito' | 'Laços';

/** Tamanho máximo do seu nome e do nome do personagem. */
export const NAME_MAX = 20;

export const ATTRIBUTES: Attribute[] = ['Sabedoria', 'Foco', 'Vigor', 'Ordem', 'Espírito', 'Laços'];

export const CATEGORIES: Category[] = [
  { id: 'estudo', name: 'Estudo', attribute: 'Sabedoria' },
  { id: 'trabalho', name: 'Trabalho', attribute: 'Foco' },
  { id: 'saude', name: 'Saúde', attribute: 'Vigor' },
  { id: 'casa', name: 'Casa', attribute: 'Ordem' },
  { id: 'lazer', name: 'Lazer', attribute: 'Espírito' },
  { id: 'social', name: 'Social', attribute: 'Laços' },
  { id: 'descanso', name: 'Descanso', attribute: 'Vigor' },
  { id: 'outro', name: 'Outro', attribute: null },
];

export function categoryName(id: CategoryId): string {
  return CATEGORIES.find((c) => c.id === id)?.name ?? 'Outro';
}

export const DIFFICULTIES: { id: Difficulty; name: string; mult: number; hint: string }[] = [
  { id: 'leve', name: 'Leve', mult: 0.75, hint: 'Sem esforço: refeições, rotina da casa' },
  { id: 'normal', name: 'Normal', mult: 1, hint: 'O padrão da maioria das tarefas' },
  { id: 'dificil', name: 'Difícil', mult: 1.5, hint: 'Exige foco ou esforço de verdade' },
];

export const AGENDA_TYPES: { id: AgendaType; name: string; icon: string }[] = [
  { id: 'compromisso', name: 'Compromisso', icon: 'calendar-clock' },
  { id: 'prova', name: 'Prova', icon: 'graduation-cap' },
  { id: 'projeto', name: 'Projeto', icon: 'clipboard-list' },
  { id: 'entrega', name: 'Entrega', icon: 'send' },
  { id: 'lembrete', name: 'Lembrete', icon: 'bell' },
];

export function agendaTypeName(id: AgendaType): string {
  return AGENDA_TYPES.find((t) => t.id === id)?.name ?? 'Lembrete';
}

export const PRIORITIES: { id: Priority; name: string; hex: string }[] = [
  { id: 1, name: 'Baixa', hex: '#6FA8DC' },
  { id: 2, name: 'Média', hex: '#E9B85C' },
  { id: 3, name: 'Alta', hex: '#E7833F' },
  { id: 4, name: 'Crítica', hex: '#E5534B' },
];

export function priorityInfo(p: Priority) {
  return PRIORITIES[p - 1];
}

export const NOTE_EMOJIS = ['📝', '💡', '📌', '📚', '🛒', '🎯', '💼', '🏋️', '🍳', '✈️', '💰', '🎵', '🧠', '❤️', '🌵', '⭐'];
