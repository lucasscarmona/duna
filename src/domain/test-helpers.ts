import type { RoutineBlock, TaskLog, Weekday } from './types';
import { logId } from './tracking';

let seq = 0;

export function mkBlock(partial: Partial<RoutineBlock> = {}): RoutineBlock {
  seq++;
  const id = partial.id ?? `b${seq}`;
  return {
    id,
    routineId: 'r1',
    seriesId: partial.seriesId ?? id,
    title: `Tarefa ${seq}`,
    icon: 'book-open',
    color: 'ceu',
    category: 'estudo',
    difficulty: 'normal',
    days: [1, 2, 3, 4, 5] as Weekday[],
    startMin: 8 * 60,
    durationMin: 60,
    validFrom: '2026-11-01',
    validTo: null,
    notes: '',
    createdAt: '2026-11-01T10:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
    deletedAt: null,
    ...partial,
  };
}

export function mkLog(block: RoutineBlock, date: string, status: TaskLog['status'] = 'done'): TaskLog {
  return {
    id: logId(block.seriesId, date),
    seriesId: block.seriesId,
    blockId: block.id,
    date,
    status,
    xp: 10,
    amber: 3,
    snapshot: {
      title: block.title,
      icon: block.icon,
      color: block.color,
      category: block.category,
      difficulty: block.difficulty,
      startMin: block.startMin,
      durationMin: block.durationMin,
    },
    createdAt: '',
    updatedAt: '',
    deletedAt: null,
  };
}
