import { achievementStats, pendingAchievements, type Achievement } from '../domain/achievements';
import { bossState } from '../domain/agenda';
import { NAME_MAX } from '../domain/constants';
import {
  agendaXp,
  amberForXp,
  BOSS_BONUS,
  capAgendaXp,
  computeTotals,
  DAY_BONUS,
  ledgerId,
  LEVEL_UP_AMBER,
  rankFor,
  statusXp,
  SUBTASK_XP,
  taskXp,
} from '../domain/game';
import { isEmptyNote, TRASH_DAYS } from '../domain/notes';
import { streakOf } from '../domain/progress';
import {
  blocksOn,
  clampTiming,
  isCurrent,
  normalizeDays,
  planBlockDelete,
  planBlockEdit,
  type BlockPatch,
} from '../domain/routine';
import {
  clampRewardPrice,
  REWARD_TITLE_MAX,
  SHIELD_MAX,
  SHIELD_PRICE,
  shopItem,
  type ShopSlot,
} from '../domain/shop';
import { ROUTINE_TEMPLATES, templateTiming } from '../domain/templates';
import { canCheck, dayStats, logId, makeLookup } from '../domain/tracking';
import type {
  AgendaType,
  CategoryId,
  CharacterLook,
  Difficulty,
  DunaData,
  ID,
  ISODate,
  LedgerEntry,
  LedgerSource,
  LogStatus,
  Note,
  Priority,
  RoutineBlock,
  Settings,
  Subtask,
  TaskColorId,
  TaskSnapshot,
  Weekday,
} from '../domain/types';
import { addDays, logicalDate, nowISO } from '../lib/dates';
import { uid } from '../lib/id';
import { createInitialData, isDunaExport, migrateData } from './initial';
import { emptySyncMeta, useDuna } from './store';

const data = () => useDuna.getState().data;

function mutate(fn: (d: DunaData) => void): void {
  useDuna.setState((s) => {
    fn(s.data);
  });
}

/** O dia lógico atual, respeitando a hora de virada. */
export function currentToday(): ISODate {
  return logicalDate(new Date(), data().settings.dayStartHour);
}

/* ------------------------------------------------------------------ */
/* Extrato de XP                                                       */
/* ------------------------------------------------------------------ */

type LedgerInput = Omit<LedgerEntry, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>;

function putLedger(d: DunaData, e: LedgerInput, now: string): void {
  const id = ledgerId(e.source, e.sourceId);
  const prev = d.ledger[id];
  d.ledger[id] = { ...e, id, createdAt: prev?.createdAt ?? now, updatedAt: now, deletedAt: null };
}

function dropLedger(d: DunaData, source: LedgerSource, sourceId: string, now: string): void {
  const e = d.ledger[ledgerId(source, sourceId)];
  if (e && !e.deletedAt) {
    e.deletedAt = now;
    e.updatedAt = now;
  }
}

function hasLedger(d: DunaData, source: LedgerSource, sourceId: string): boolean {
  const e = d.ledger[ledgerId(source, sourceId)];
  return Boolean(e && !e.deletedAt);
}

/** Executa a ação e, se o nível subiu, agenda a comemoração. */
function withCelebration<T>(fn: () => T): T {
  const before = computeTotals(data().ledger).level;
  const result = fn();
  const after = computeTotals(data().ledger).level;
  if (after > before) {
    const rank = rankFor(after).name;
    useDuna.setState((s) => {
      s.celebration = {
        level: after,
        rank,
        newRank: rank !== rankFor(before).name,
        amber: (after - before) * LEVEL_UP_AMBER,
      };
    });
  }
  return result;
}

export function dismissCelebration(): void {
  useDuna.setState((s) => {
    s.celebration = null;
  });
}

/* ------------------------------------------------------------------ */
/* Marcar tarefas                                                      */
/* ------------------------------------------------------------------ */

/** O bônus de dia perfeito só vale com pelo menos 3 tarefas no dia. */
export const MIN_TASKS_FOR_DAY_BONUS = 3;

function snapshotOf(b: RoutineBlock): TaskSnapshot {
  return {
    title: b.title,
    icon: b.icon,
    color: b.color,
    category: b.category,
    difficulty: b.difficulty,
    startMin: b.startMin,
    durationMin: b.durationMin,
  };
}

export interface CheckResult {
  ok: boolean;
  /** Variação de XP da própria tarefa (sem bônus). */
  xp: number;
  bonus: 'gained' | 'lost' | null;
  message?: string;
}

export function setTaskStatus(seriesId: ID, date: ISODate, status: LogStatus | null): CheckResult {
  const today = currentToday();
  if (!canCheck(date, today)) {
    return {
      ok: false,
      xp: 0,
      bonus: null,
      message: date > today ? 'Esse dia ainda não chegou.' : 'Esse dia já fechou: dá para marcar só hoje e ontem.',
    };
  }
  const d0 = data();
  const id = logId(seriesId, date);
  const block = blocksOn(Object.values(d0.blocks), date).find((b) => b.seriesId === seriesId);
  const existing = d0.logs[id];
  if (!block && !existing) return { ok: false, xp: 0, bonus: null, message: 'Tarefa não encontrada.' };
  const prevXp = existing && !existing.deletedAt ? existing.xp : 0;
  let gained = 0;
  let bonus: CheckResult['bonus'] = null;

  withCelebration(() =>
    mutate((d) => {
      const now = nowISO();
      if (status === null) {
        const log = d.logs[id];
        if (log && !log.deletedAt) {
          log.deletedAt = now;
          log.updatedAt = now;
        }
        dropLedger(d, 'task', id, now);
        gained = -prevXp;
      } else {
        const snapshot = block ? snapshotOf(block) : existing!.snapshot;
        const xp = statusXp(status, taskXp(snapshot.durationMin, snapshot.difficulty));
        const amber = amberForXp(xp);
        d.logs[id] = {
          id,
          seriesId,
          blockId: block?.id ?? existing!.blockId,
          date,
          status,
          xp,
          amber,
          snapshot,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          deletedAt: null,
        };
        if (xp > 0) {
          putLedger(d, { source: 'task', sourceId: id, date, xp, amber, label: snapshot.title, category: snapshot.category }, now);
        } else {
          dropLedger(d, 'task', id, now);
        }
        gained = xp - prevXp;
      }

      const stats = dayStats(Object.values(d.blocks), makeLookup(d.logs), date);
      const deserves = stats.perfect && stats.effective >= MIN_TASKS_FOR_DAY_BONUS;
      if (deserves && !hasLedger(d, 'day-bonus', date)) {
        putLedger(
          d,
          { source: 'day-bonus', sourceId: date, date, xp: DAY_BONUS.xp, amber: DAY_BONUS.amber, label: 'Dia perfeito', category: null },
          now,
        );
        bonus = 'gained';
      } else if (!deserves && hasLedger(d, 'day-bonus', date)) {
        dropLedger(d, 'day-bonus', date, now);
        bonus = 'lost';
      }
    }),
  );
  return { ok: true, xp: gained, bonus };
}

/* ------------------------------------------------------------------ */
/* Rotina                                                              */
/* ------------------------------------------------------------------ */

export interface BlockInput {
  title: string;
  icon: string;
  color: TaskColorId;
  category: CategoryId;
  difficulty: Difficulty;
  days: Weekday[];
  startMin: number;
  durationMin: number;
  notes: string;
}

function activeRoutineId(d: DunaData): ID {
  const routines = Object.values(d.routines).filter((r) => !r.deletedAt);
  return (routines.find((r) => r.active) ?? routines[0]).id;
}

export function createBlock(input: BlockInput): ID {
  const id = uid();
  const now = nowISO();
  const today = currentToday();
  const timing = clampTiming(input.startMin, input.durationMin);
  mutate((d) => {
    d.blocks[id] = {
      id,
      seriesId: id,
      routineId: activeRoutineId(d),
      title: input.title.trim() || 'Tarefa',
      icon: input.icon,
      color: input.color,
      category: input.category,
      difficulty: input.difficulty,
      days: normalizeDays(input.days.length ? input.days : [1]),
      ...timing,
      notes: input.notes,
      validFrom: today,
      validTo: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
  });
  return id;
}

/** Edita uma tarefa preservando o histórico. Devolve o id da versão atual. */
export function updateBlock(id: ID, patch: BlockPatch): ID {
  const block = data().blocks[id];
  if (!block) return id;
  const clean: BlockPatch = { ...patch };
  if (clean.title !== undefined) clean.title = clean.title.trim() || block.title;
  if (clean.startMin !== undefined || clean.durationMin !== undefined) {
    Object.assign(clean, clampTiming(clean.startMin ?? block.startMin, clean.durationMin ?? block.durationMin));
  }
  if (clean.days && clean.days.length === 0) delete clean.days;
  const plan = planBlockEdit(block, clean, currentToday(), { newId: uid(), now: nowISO() });
  mutate((d) => {
    Object.assign(d.blocks[id], plan.update);
    if (plan.create) d.blocks[plan.create.id] = plan.create;
  });
  return plan.create?.id ?? id;
}

export function deleteBlock(id: ID): RoutineBlock | null {
  const block = data().blocks[id];
  if (!block) return null;
  const update = planBlockDelete(block, currentToday(), nowISO());
  mutate((d) => {
    Object.assign(d.blocks[id], update);
  });
  return block;
}

/** Desfaz uma exclusão (botão "Desfazer" do aviso). */
export function restoreBlock(previous: RoutineBlock): void {
  mutate((d) => {
    d.blocks[previous.id] = { ...previous, updatedAt: nowISO() };
  });
}

/** Edita só um dia de uma tarefa repetida: esse dia vira uma tarefa separada. */
export function splitOccurrence(id: ID, wd: Weekday, patch: BlockPatch): ID {
  const block = data().blocks[id];
  if (!block) return id;
  if (block.days.length <= 1) return updateBlock(id, patch);
  updateBlock(id, { days: block.days.filter((x) => x !== wd) });
  const m = { ...block, ...patch };
  return createBlock({
    title: m.title,
    icon: m.icon,
    color: m.color,
    category: m.category,
    difficulty: m.difficulty,
    days: [wd],
    startMin: m.startMin,
    durationMin: m.durationMin,
    notes: m.notes,
  });
}

/**
 * Arrastar na grade. Mesmo dia: muda o horário em todos os dias da tarefa.
 * Outro dia com o mesmo horário: troca o dia. Outro dia e outro horário numa
 * tarefa repetida: só aquele dia muda (vira uma tarefa separada).
 */
export function moveOccurrence(id: ID, fromWd: Weekday, toWd: Weekday, startMin: number): ID {
  const block = data().blocks[id];
  if (!block) return id;
  if (fromWd === toWd) return updateBlock(id, { startMin });
  if (block.days.includes(toWd)) return updateBlock(id, { startMin });
  if (block.days.length > 1 && startMin !== block.startMin) {
    updateBlock(id, { days: block.days.filter((x) => x !== fromWd) });
    return createBlock({ ...snapshotOf(block), days: [toWd], startMin, notes: block.notes });
  }
  return updateBlock(id, { days: block.days.map((x) => (x === fromWd ? toWd : x)), startMin });
}

/** "Copiar segunda para terça a sexta". Devolve quantas tarefas foram copiadas. */
export function copyDay(fromWd: Weekday, toWds: Weekday[]): number {
  const source = Object.values(data().blocks).filter((b) => isCurrent(b) && b.days.includes(fromWd));
  for (const b of source) updateBlock(b.id, { days: normalizeDays([...b.days, ...toWds]) });
  return source.length;
}

export function clearDay(wd: Weekday): number {
  const blocks = Object.values(data().blocks).filter((b) => isCurrent(b) && b.days.includes(wd));
  for (const b of blocks) {
    if (b.days.length === 1) deleteBlock(b.id);
    else updateBlock(b.id, { days: b.days.filter((x) => x !== wd) });
  }
  return blocks.length;
}

export function applyTemplate(templateId: string, mode: 'add' | 'replace'): number {
  const tpl = ROUTINE_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return 0;
  if (mode === 'replace') {
    for (const b of Object.values(data().blocks)) if (isCurrent(b)) deleteBlock(b.id);
  }
  for (const tb of tpl.blocks) {
    createBlock({
      title: tb.title,
      icon: tb.icon,
      color: tb.color,
      category: tb.category,
      difficulty: tb.difficulty,
      days: tb.days,
      ...templateTiming(tb),
      notes: '',
    });
  }
  return tpl.blocks.length;
}

/* ------------------------------------------------------------------ */
/* Personagem e configurações                                          */
/* ------------------------------------------------------------------ */

export function updateSettings(patch: Partial<Omit<Settings, 'updatedAt'>>): void {
  mutate((d) => {
    Object.assign(d.settings, patch, { updatedAt: nowISO() });
  });
}

export function updateCharacter(patch: { name?: string; look?: Partial<CharacterLook> }): void {
  mutate((d) => {
    if (patch.name !== undefined) d.character.name = patch.name.trim().slice(0, NAME_MAX) || d.character.name || 'Viajante';
    if (patch.look) Object.assign(d.character.look, patch.look);
    d.character.updatedAt = nowISO();
  });
}

export function completeOnboarding(input: {
  displayName: string;
  characterName: string;
  look: CharacterLook;
  templateId: string;
}): void {
  updateCharacter({ name: input.characterName, look: input.look });
  applyTemplate(input.templateId, 'replace');
  updateSettings({ displayName: input.displayName.trim().slice(0, NAME_MAX), onboarded: true });
}

/* ------------------------------------------------------------------ */
/* Loja, escudos, recompensas pessoais e conquistas                     */
/* ------------------------------------------------------------------ */

export type ShopResult = { ok: true; sourceId: string } | { ok: false; message: string };

const nf = new Intl.NumberFormat('pt-BR');

/** Confere o saldo antes de gastar. */
function cannotAfford(price: number): string | null {
  const { amber } = computeTotals(data().ledger);
  return amber < price ? `Faltam ${nf.format(price - amber)} Âmbar.` : null;
}

function spend(source: LedgerSource, sourceId: string, amber: number, label: string): void {
  mutate((d) => {
    putLedger(d, { source, sourceId, date: currentToday(), xp: 0, amber: -amber, label, category: null }, nowISO());
  });
}

/** Desfaz uma compra ou um resgate (botão "Desfazer" do aviso). */
export function undoSpend(source: 'loja' | 'escudo' | 'recompensa', sourceId: string): void {
  mutate((d) => {
    const now = nowISO();
    dropLedger(d, source, sourceId, now);
    if (source === 'loja') {
      const item = shopItem(sourceId);
      if (item && d.character.look[item.slot] === item.id) {
        d.character.look[item.slot] = null;
        d.character.updatedAt = now;
      }
    }
  });
}

/** Compra um item do personagem (cada item, uma vez só) e já coloca no personagem. */
export function buyItem(itemId: string): ShopResult {
  const item = shopItem(itemId);
  if (!item) return { ok: false, message: 'Item não encontrado.' };
  const d = data();
  if (hasLedger(d, 'loja', item.id)) return { ok: false, message: 'Você já tem esse item.' };
  if (computeTotals(d.ledger).level < item.minLevel) return { ok: false, message: `Disponível a partir do nível ${item.minLevel}.` };
  const short = cannotAfford(item.price);
  if (short) return { ok: false, message: short };
  spend('loja', item.id, item.price, item.name);
  equipItem(item.slot, item.id);
  return { ok: true, sourceId: item.id };
}

/** Coloca (ou tira, com null) um item comprado. */
export function equipItem(slot: ShopSlot, itemId: string | null): boolean {
  if (itemId !== null) {
    const item = shopItem(itemId);
    if (!item || item.slot !== slot || !hasLedger(data(), 'loja', item.id)) return false;
  }
  updateCharacter({ look: { [slot]: itemId } });
  return true;
}

export function buyShield(): ShopResult {
  const d = data();
  if (streakOf(d, currentToday()).shieldsLeft >= SHIELD_MAX) {
    return { ok: false, message: `Você já tem ${SHIELD_MAX} escudos, o máximo.` };
  }
  const short = cannotAfford(SHIELD_PRICE);
  if (short) return { ok: false, message: short };
  const sourceId = uid();
  spend('escudo', sourceId, SHIELD_PRICE, 'Escudo da sequência');
  return { ok: true, sourceId };
}

export interface RewardInput {
  title: string;
  emoji: string;
  price: number;
}

export function saveReward(id: ID | null, input: RewardInput): ID {
  const rewardId = id ?? uid();
  const now = nowISO();
  mutate((d) => {
    const prev = d.rewards[rewardId];
    d.rewards[rewardId] = {
      id: rewardId,
      title: input.title.trim().slice(0, REWARD_TITLE_MAX) || 'Recompensa',
      emoji: input.emoji || '🎁',
      price: clampRewardPrice(input.price),
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    };
  });
  return rewardId;
}

export function deleteReward(id: ID): void {
  mutate((d) => {
    const r = d.rewards[id];
    if (!r || r.deletedAt) return;
    r.deletedAt = nowISO();
    r.updatedAt = r.deletedAt;
  });
}

export function restoreReward(id: ID): void {
  mutate((d) => {
    const r = d.rewards[id];
    if (!r) return;
    r.deletedAt = null;
    r.updatedAt = nowISO();
  });
}

/** Troca Âmbar por uma recompensa pessoal. */
export function redeemReward(id: ID): ShopResult {
  const r = data().rewards[id];
  if (!r || r.deletedAt) return { ok: false, message: 'Recompensa não encontrada.' };
  const short = cannotAfford(r.price);
  if (short) return { ok: false, message: short };
  const sourceId = uid();
  spend('recompensa', sourceId, r.price, `${r.emoji} ${r.title}`);
  return { ok: true, sourceId };
}

/**
 * Registra as conquistas alcançadas que ainda não estão no extrato e devolve
 * as novas. O id é fixo por conquista: dois aparelhos nunca pagam duas vezes.
 */
export function unlockAchievements(): Achievement[] {
  const d = data();
  const today = currentToday();
  const streak = streakOf(d, today);
  // Escudo que ainda pode voltar (ontem, que dá para marcar) não conta.
  const saves = streak.protectedDays.filter((day) => day <= addDays(today, -2)).length;
  const pending = pendingAchievements(achievementStats(d, { best: streak.best, protectedDays: saves }), d.ledger);
  if (!pending.length) return [];
  mutate((draft) => {
    const now = nowISO();
    for (const a of pending) {
      putLedger(draft, { source: 'conquista', sourceId: a.id, date: today, xp: 0, amber: a.amber, label: `Conquista: ${a.name}`, category: null }, now);
    }
  });
  return pending;
}

/* ------------------------------------------------------------------ */
/* Agenda                                                              */
/* ------------------------------------------------------------------ */

export interface AgendaInput {
  type: AgendaType;
  title: string;
  date: ISODate | null;
  time: string | null;
  priority: Priority;
  notes: string;
  subtasks: Subtask[];
}

export function saveAgendaItem(id: ID | null, input: AgendaInput): ID {
  const itemId = id ?? uid();
  const now = nowISO();
  mutate((d) => {
    const prev = d.agenda[itemId];
    // "feito" das subtarefas só muda por toggleSubtask (que dá o XP).
    const doneById = new Map(prev?.subtasks.map((s) => [s.id, s.done]) ?? []);
    const subtasks = input.subtasks
      .filter((s) => s.title.trim())
      .map((s) => ({ id: s.id, title: s.title.trim(), done: doneById.get(s.id) ?? false }));
    d.agenda[itemId] = {
      id: itemId,
      type: input.type,
      title: input.title.trim() || 'Sem título',
      date: input.date,
      time: input.date ? input.time : null,
      priority: input.priority,
      notes: input.notes,
      subtasks,
      done: prev?.done ?? false,
      doneAt: prev?.doneAt ?? null,
      doneDate: prev?.doneDate ?? null,
      createdAt: prev?.createdAt ?? now,
      updatedAt: now,
      deletedAt: null,
    };
  });
  return itemId;
}

function agendaXpOn(d: DunaData, date: ISODate): number {
  let sum = 0;
  for (const e of Object.values(d.ledger)) {
    if (!e.deletedAt && e.date === date && (e.source === 'agenda' || e.source === 'subtask')) sum += e.xp;
  }
  return sum;
}

export function setAgendaDone(id: ID, done: boolean): { xp: number; boss: boolean } {
  const item = data().agenda[id];
  if (!item || item.deletedAt || item.done === done) return { xp: 0, boss: false };
  const today = currentToday();
  let xp = 0;
  let boss = false;
  withCelebration(() =>
    mutate((d) => {
      const it = d.agenda[id];
      const now = nowISO();
      it.done = done;
      it.updatedAt = now;
      if (done) {
        it.doneAt = now;
        it.doneDate = today;
        xp = capAgendaXp(agendaXp(it.type, it.priority), agendaXpOn(d, today));
        putLedger(d, { source: 'agenda', sourceId: id, date: today, xp, amber: amberForXp(xp), label: it.title, category: null }, now);
        const b = bossState(it);
        if (b && b.remaining === 0 && (!it.date || today <= it.date)) {
          putLedger(
            d,
            {
              source: 'boss',
              sourceId: id,
              date: today,
              xp: BOSS_BONUS.xp,
              amber: BOSS_BONUS.amber,
              label: `Chefão derrotado: ${it.title}`,
              category: null,
            },
            now,
          );
          boss = true;
        }
      } else {
        it.doneAt = null;
        it.doneDate = null;
        dropLedger(d, 'agenda', id, now);
        dropLedger(d, 'boss', id, now);
      }
    }),
  );
  return { xp, boss };
}

export function toggleSubtask(itemId: ID, subId: ID): { xp: number; done: boolean } {
  const item = data().agenda[itemId];
  const sub = item?.subtasks.find((s) => s.id === subId);
  if (!item || !sub) return { xp: 0, done: false };
  const today = currentToday();
  let xp = 0;
  withCelebration(() =>
    mutate((d) => {
      const it = d.agenda[itemId];
      const s = it.subtasks.find((x) => x.id === subId)!;
      const now = nowISO();
      s.done = !s.done;
      it.updatedAt = now;
      const key = `${itemId}:${subId}`;
      if (s.done) {
        xp = capAgendaXp(SUBTASK_XP, agendaXpOn(d, today));
        putLedger(d, { source: 'subtask', sourceId: key, date: today, xp, amber: xp > 0 ? 1 : 0, label: `${s.title} · ${it.title}`, category: null }, now);
      } else {
        dropLedger(d, 'subtask', key, now);
      }
    }),
  );
  return { xp, done: !sub.done };
}

export function deleteAgendaItem(id: ID): void {
  mutate((d) => {
    const it = d.agenda[id];
    if (!it) return;
    it.deletedAt = nowISO();
    it.updatedAt = it.deletedAt;
  });
}

export function restoreAgendaItem(id: ID): void {
  mutate((d) => {
    const it = d.agenda[id];
    if (!it) return;
    it.deletedAt = null;
    it.updatedAt = nowISO();
  });
}

/* ------------------------------------------------------------------ */
/* Notas                                                               */
/* ------------------------------------------------------------------ */

type NotePatch = Partial<Pick<Note, 'title' | 'content' | 'text' | 'color' | 'emoji' | 'tags' | 'pinned'>>;

export function createNote(init: NotePatch = {}): ID {
  const id = uid();
  const now = nowISO();
  mutate((d) => {
    d.notes[id] = {
      id,
      title: '',
      content: null,
      text: '',
      color: 'ouro',
      emoji: '📝',
      tags: [],
      pinned: false,
      ...init,
      trashedAt: null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
  });
  return id;
}

export function updateNote(id: ID, patch: NotePatch): void {
  mutate((d) => {
    const n = d.notes[id];
    if (!n) return;
    Object.assign(n, patch);
    n.updatedAt = nowISO();
  });
}

export function trashNote(id: ID): void {
  mutate((d) => {
    const n = d.notes[id];
    if (!n) return;
    n.trashedAt = nowISO();
    n.pinned = false;
    n.updatedAt = n.trashedAt;
  });
}

export function restoreNote(id: ID): void {
  mutate((d) => {
    const n = d.notes[id];
    if (!n) return;
    n.trashedAt = null;
    n.updatedAt = nowISO();
  });
}

export function deleteNoteForever(id: ID): void {
  mutate((d) => {
    const n = d.notes[id];
    if (!n) return;
    const now = nowISO();
    Object.assign(n, { deletedAt: now, updatedAt: now, title: '', text: '', content: null, tags: [] });
  });
}

/** Nota criada e deixada em branco não fica ocupando espaço. */
export function discardIfEmpty(id: ID): void {
  const n = data().notes[id];
  if (n && !n.deletedAt && !n.trashedAt && isEmptyNote(n)) deleteNoteForever(id);
}

/** Apaga de vez o que está na lixeira há mais de 30 dias. */
export function purgeTrash(): void {
  const limit = Date.now() - TRASH_DAYS * 86_400_000;
  const expired = Object.values(data().notes).filter((n) => n.trashedAt && !n.deletedAt && Date.parse(n.trashedAt) < limit);
  for (const n of expired) deleteNoteForever(n.id);
}

/* ------------------------------------------------------------------ */
/* Backup                                                              */
/* ------------------------------------------------------------------ */

export function exportJSON(): string {
  const d = data();
  return JSON.stringify({ app: 'duna', version: d.version, exportedAt: nowISO(), data: d }, null, 2);
}

export function importJSON(text: string): { ok: true } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (!isDunaExport(parsed)) return { ok: false, error: 'Esse arquivo não parece ser um backup do Duna.' };
  const next = migrateData(parsed.data);
  useDuna.setState((s) => {
    s.data = next;
    s.celebration = null;
  });
  return { ok: true };
}

/** Apaga tudo deste aparelho, inclusive o vínculo com a conta. */
export function resetAll(): void {
  useDuna.setState((s) => {
    s.data = createInitialData();
    s.sync = emptySyncMeta();
    s.celebration = null;
  });
}

/** Apaga os dados mas continua ligado à mesma conta (depois de apagar na nuvem). */
export function resetDataKeepAccount(): void {
  useDuna.setState((s) => {
    s.data = createInitialData();
    s.sync = { ...emptySyncMeta(), userId: s.sync.userId };
    s.celebration = null;
  });
}
