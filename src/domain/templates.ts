import { parseHHMM } from '../lib/dates';
import type { CategoryId, Difficulty, TaskColorId, Weekday } from './types';

export interface TemplateBlock {
  title: string;
  icon: string;
  color: TaskColorId;
  category: CategoryId;
  difficulty: Difficulty;
  days: Weekday[];
  start: string;
  end: string;
}

export interface RoutineTemplate {
  id: string;
  name: string;
  description: string;
  blocks: TemplateBlock[];
}

const UTEIS: Weekday[] = [1, 2, 3, 4, 5];
const TODOS: Weekday[] = [1, 2, 3, 4, 5, 6, 7];

export const ROUTINE_TEMPLATES: RoutineTemplate[] = [
  {
    id: 'estudante',
    name: 'Estudante',
    description: 'Aula de manhã, estudo à tarde, treino 3x por semana e leitura antes de dormir.',
    blocks: [
      { title: 'Dormir', icon: 'bed', color: 'duna', category: 'descanso', difficulty: 'leve', days: TODOS, start: '23:00', end: '07:00' },
      { title: 'Café da manhã', icon: 'coffee', color: 'poente', category: 'saude', difficulty: 'leve', days: UTEIS, start: '07:00', end: '07:30' },
      { title: 'Aula', icon: 'graduation-cap', color: 'ceu', category: 'estudo', difficulty: 'normal', days: UTEIS, start: '08:00', end: '12:00' },
      { title: 'Almoço', icon: 'utensils', color: 'poente', category: 'saude', difficulty: 'leve', days: UTEIS, start: '12:00', end: '13:00' },
      { title: 'Estudar', icon: 'book-open', color: 'crepusculo', category: 'estudo', difficulty: 'dificil', days: UTEIS, start: '14:00', end: '16:00' },
      { title: 'Treino', icon: 'dumbbell', color: 'canion', category: 'saude', difficulty: 'dificil', days: [1, 3, 5], start: '17:00', end: '18:00' },
      { title: 'Inglês', icon: 'languages', color: 'miragem', category: 'estudo', difficulty: 'normal', days: [2, 4], start: '18:30', end: '19:15' },
      { title: 'Leitura', icon: 'book-marked', color: 'rosa', category: 'lazer', difficulty: 'leve', days: TODOS, start: '22:00', end: '22:30' },
      { title: 'Planejar a semana', icon: 'list-checks', color: 'ouro', category: 'casa', difficulty: 'leve', days: [7], start: '18:00', end: '18:30' },
    ],
  },
  {
    id: 'trabalho',
    name: 'Trabalho 9–18',
    description: 'Expediente de segunda a sexta, treino cedo, casa no sábado e família no domingo.',
    blocks: [
      { title: 'Dormir', icon: 'bed', color: 'duna', category: 'descanso', difficulty: 'leve', days: TODOS, start: '23:00', end: '07:00' },
      { title: 'Treino', icon: 'dumbbell', color: 'canion', category: 'saude', difficulty: 'dificil', days: [1, 3, 5], start: '07:00', end: '08:00' },
      { title: 'Trabalho', icon: 'briefcase', color: 'anil', category: 'trabalho', difficulty: 'normal', days: UTEIS, start: '09:00', end: '12:00' },
      { title: 'Almoço', icon: 'utensils', color: 'poente', category: 'saude', difficulty: 'leve', days: UTEIS, start: '12:00', end: '13:00' },
      { title: 'Trabalho', icon: 'laptop', color: 'anil', category: 'trabalho', difficulty: 'normal', days: UTEIS, start: '13:00', end: '18:00' },
      { title: 'Caminhada', icon: 'footprints', color: 'palmeira', category: 'saude', difficulty: 'normal', days: [2, 4], start: '18:30', end: '19:00' },
      { title: 'Leitura', icon: 'book-marked', color: 'rosa', category: 'lazer', difficulty: 'leve', days: TODOS, start: '22:00', end: '22:30' },
      { title: 'Cuidar da casa', icon: 'house', color: 'ouro', category: 'casa', difficulty: 'normal', days: [6], start: '10:00', end: '12:00' },
      { title: 'Família e amigos', icon: 'users', color: 'cacto', category: 'social', difficulty: 'leve', days: [7], start: '15:00', end: '18:00' },
    ],
  },
  {
    id: 'vazio',
    name: 'Começar do zero',
    description: 'Uma grade em branco para montar do seu jeito.',
    blocks: [],
  },
];

export function templateTiming(t: TemplateBlock): { startMin: number; durationMin: number } {
  const s = parseHHMM(t.start) ?? 0;
  const e = parseHHMM(t.end) ?? s + 60;
  return { startMin: s, durationMin: e > s ? e - s : e + 1440 - s };
}
