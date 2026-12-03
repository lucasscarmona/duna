import type { DunaData } from '../domain/types';

export const DATA_VERSION = 1;

export function createInitialData(now = new Date()): DunaData {
  const ts = now.toISOString();
  // Id fixo: aparelhos diferentes da mesma conta compartilham a rotina principal.
  const routineId = 'principal';
  return {
    version: DATA_VERSION,
    settings: {
      displayName: '',
      dayStartHour: 3,
      weekStartsOn: 1,
      gridStartHour: 5,
      gridEndHour: 24,
      snapMinutes: 15,
      reduceMotion: false,
      onboarded: false,
      reminders: { taskLead: 10, morning: '07:30', streak: '21:00' },
      focus: { focusMin: 25, breakMin: 5 },
      updatedAt: ts,
    },
    character: {
      name: 'Viajante',
      look: { skin: 1, hairStyle: 'curto', hairColor: 1, tunic: 2, scarf: 0, hat: null, accessory: null, pet: null, scene: null },
      updatedAt: ts,
    },
    routines: {
      [routineId]: { id: routineId, name: 'Minha rotina', active: true, createdAt: ts, updatedAt: ts, deletedAt: null },
    },
    blocks: {},
    logs: {},
    ledger: {},
    agenda: {},
    notes: {},
    rewards: {},
    habits: {},
    habitLogs: {},
    missions: {},
    focus: {},
  };
}

/** Completa dados antigos ou importados com o que faltar. */
export function migrateData(raw: unknown): DunaData {
  const base = createInitialData();
  const d = (raw ?? {}) as Partial<DunaData>;
  const routines = d.routines && Object.keys(d.routines).length ? d.routines : base.routines;
  return {
    version: DATA_VERSION,
    settings: {
      ...base.settings,
      ...d.settings,
      reminders: { ...base.settings.reminders, ...d.settings?.reminders },
      focus: { ...base.settings.focus, ...d.settings?.focus },
    },
    character: { ...base.character, ...d.character, look: { ...base.character.look, ...d.character?.look } },
    routines,
    blocks: d.blocks ?? {},
    logs: d.logs ?? {},
    ledger: d.ledger ?? {},
    agenda: d.agenda ?? {},
    notes: d.notes ?? {},
    rewards: d.rewards ?? {},
    habits: d.habits ?? {},
    habitLogs: d.habitLogs ?? {},
    missions: d.missions ?? {},
    focus: d.focus ?? {},
  };
}

export function isDunaExport(value: unknown): value is { app: 'duna'; data: DunaData } {
  if (!value || typeof value !== 'object') return false;
  const v = value as { app?: unknown; data?: unknown };
  if (v.app !== 'duna' || !v.data || typeof v.data !== 'object') return false;
  const data = v.data as Record<string, unknown>;
  return ['settings', 'blocks', 'logs', 'ledger', 'agenda', 'notes'].every((k) => typeof data[k] === 'object' && data[k] !== null);
}
