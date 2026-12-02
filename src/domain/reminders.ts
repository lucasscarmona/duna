import { addDays, formatMinutes, logicalDate, parseHHMM } from '../lib/dates';
import { agendaTypeName } from './constants';
import { STREAK_THRESHOLD, taskXp } from './game';
import { streakOf } from './progress';
import { blocksOn } from './routine';
import { dayStats, makeLookup } from './tracking';
import type { AgendaItem, DunaData, ISODate, ReminderPrefs, RoutineBlock, Settings } from './types';

/*
 * Lembretes calculados no aparelho. O app manda a lista para o servidor, que só
 * entrega na hora certa. Cada lembrete tem uma chave estável: se a lista for
 * enviada de novo, o que já saiu não sai outra vez.
 */

export const DEFAULT_REMINDERS: ReminderPrefs = { taskLead: 10, morning: '07:30', streak: '21:00' };
export const TASK_LEAD_OPTIONS = [0, 5, 10, 15, 30] as const;
export const MORNING_OPTIONS = halfHours(5 * 60, 11 * 60);
export const STREAK_OPTIONS = halfHours(18 * 60, 23 * 60 + 30);

/** Quantos dias (a partir de hoje) vão para o servidor. */
export const REMINDER_DAYS = 7;
/** Limite aceito pelo servidor por envio. */
export const MAX_REMINDERS = 300;

export interface ReminderItem {
  chave: string;
  /** Quando enviar (ISO, UTC). */
  enviar_em: string;
  titulo: string;
  corpo: string;
  /** Tela que abre ao tocar. */
  url: string;
  /** Segundos que o serviço de push tenta entregar. */
  validade: number;
}

function halfHours(from: number, to: number): string[] {
  const out: string[] = [];
  for (let m = from; m <= to; m += 30) out.push(formatMinutes(m));
  return out;
}

export function reminderPrefs(settings: Pick<Settings, 'reminders'>): ReminderPrefs {
  return { ...DEFAULT_REMINDERS, ...settings.reminders };
}

/** Momento local: meia-noite do dia + minutos (passa da meia-noite se precisar). */
export function dateAt(date: ISODate, minutes: number): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minutes);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

function item(chave: string, at: Date, titulo: string, corpo: string, url: string, validade: number): ReminderItem {
  return {
    chave: cut(chave, 120),
    enviar_em: at.toISOString(),
    titulo: cut(titulo, 120),
    corpo: cut(corpo, 300),
    url,
    validade: Math.round(Math.min(86_400, Math.max(60, validade))),
  };
}

function taskReminders(blocks: RoutineBlock[], date: ISODate, lead: number, logged: (b: RoutineBlock) => boolean): ReminderItem[] {
  return blocksOn(blocks, date)
    .filter((b) => !logged(b))
    .map((b) => {
      const start = dateAt(date, b.startMin);
      const when = new Date(start.getTime() - lead * 60_000);
      const title = lead > 0 ? `${b.title} em ${lead} min` : `Agora: ${b.title}`;
      const body = `${formatMinutes(b.startMin)} às ${formatMinutes(b.startMin + b.durationMin)} · vale ${taskXp(b.durationMin, b.difficulty)} XP`;
      return item(`tarefa:${b.seriesId}:${date}:${b.startMin}`, when, title, body, '#/', lead * 60 + 15 * 60);
    });
}

function agendaReminders(items: AgendaItem[], lead: number | null): ReminderItem[] {
  const out: ReminderItem[] = [];
  for (const it of items) {
    if (!it.date || !it.time) continue;
    const minutes = parseHHMM(it.time);
    if (minutes === null) continue;
    const at = dateAt(it.date, minutes);
    const chave = `agenda:${it.id}:${it.date}:${it.time}`;
    if (it.type === 'lembrete') {
      // Um lembrete da agenda é avisado na hora marcada, mesmo com os avisos de tarefa desligados.
      out.push(item(chave, at, it.title, `Lembrete da agenda · ${it.time}`, '#/agenda', 3600));
    } else if (lead !== null) {
      const when = new Date(at.getTime() - lead * 60_000);
      const title = lead > 0 ? `${it.title} em ${lead} min` : `Agora: ${it.title}`;
      out.push(item(chave, when, title, `${agendaTypeName(it.type)} às ${it.time}`, '#/agenda', lead * 60 + 15 * 60));
    }
  }
  return out;
}

function listTitles(items: AgendaItem[], max = 2): string {
  const names = items.slice(0, max).map((it) => (it.time ? `${it.title} às ${it.time}` : it.title));
  const rest = items.length - names.length;
  if (rest > 0) return `${names.join(', ')} e mais ${rest}`;
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0];
}

const byTime = (a: AgendaItem, b: AgendaItem) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99') || a.title.localeCompare(b.title, 'pt-BR');

function morningReminder(
  name: string,
  date: ISODate,
  time: string,
  blocks: RoutineBlock[],
  agenda: AgendaItem[],
): ReminderItem | null {
  const minutes = parseHHMM(time);
  if (minutes === null) return null;
  const tasks = blocksOn(blocks, date);
  const today = agenda.filter((it) => it.date === date).sort(byTime);
  const tomorrow = agenda
    .filter((it) => it.date === addDays(date, 1) && (it.type === 'prova' || it.type === 'entrega' || it.type === 'projeto'))
    .sort(byTime);
  if (!tasks.length && !today.length && !tomorrow.length) return null;

  const parts: string[] = [];
  if (tasks.length) {
    const next = tasks.find((b) => b.startMin >= minutes);
    const count = plural(tasks.length, 'tarefa', 'tarefas');
    parts.push(next ? `Hoje: ${count}, a próxima é ${next.title} às ${formatMinutes(next.startMin)}.` : `Hoje: ${count}.`);
  }
  if (today.length) parts.push(`Na agenda: ${listTitles(today)}.`);
  if (tomorrow.length) parts.push(`Amanhã: ${listTitles(tomorrow)}.`);
  const title = name ? `Bom dia, ${name}!` : 'Bom dia!';
  return item(`manha:${date}`, dateAt(date, minutes), title, parts.join(' '), '#/', 3 * 3600);
}

function streakReminder(
  date: ISODate,
  time: string,
  today: ISODate,
  blocks: RoutineBlock[],
  lookup: ReturnType<typeof makeLookup>,
  streak: { current: number; shieldsLeft: number },
): ReminderItem | null {
  const minutes = parseHHMM(time);
  if (minutes === null) return null;
  const s = dayStats(blocks, lookup, date);
  if (s.effective <= 0) return null;
  const doneEq = s.done + s.partial * 0.5;
  const need = Math.ceil(STREAK_THRESHOLD * s.effective - doneEq - 1e-9);
  const open = s.total - s.done - s.partial - s.skipped;
  // Já chegou aos 70%, ou não tem mais como chegar: não avisa.
  if (need <= 0 || need > open) return null;

  const missing = plural(need, 'tarefa', 'tarefas');
  let title = `Faltam ${missing} para os 70% de hoje`;
  let body = 'Marque o que você já fez para manter a sequência.';
  if (date === today && streak.current > 0) {
    const days = plural(streak.current, 'dia', 'dias');
    if (streak.shieldsLeft > 0) {
      body = `Se não der, um escudo segura sua sequência de ${days}.`;
    } else {
      title = `Sua sequência de ${days} está em risco`;
      body = `Faltam ${missing} para chegar aos 70% hoje.`;
    }
  }
  return item(`sequencia:${date}`, dateAt(date, minutes), title, body, '#/', 2 * 3600);
}

/**
 * Lembretes de hoje até daqui a REMINDER_DAYS dias. Inclui os que já passaram
 * hoje (o servidor ignora), para a lista só mudar quando os dados mudam.
 */
export function buildReminders(
  data: Pick<DunaData, 'settings' | 'blocks' | 'logs' | 'ledger' | 'agenda'>,
  now: Date,
): ReminderItem[] {
  const prefs = reminderPrefs(data.settings);
  const today = logicalDate(now, data.settings.dayStartHour);
  const dayStart = dateAt(today, data.settings.dayStartHour * 60).getTime();
  const blocks = Object.values(data.blocks).filter((b) => !b.deletedAt);
  const lookup = makeLookup(data.logs);
  const agenda = Object.values(data.agenda).filter((it) => !it.deletedAt && !it.done);
  const streak = prefs.streak ? streakOf(data, today) : { current: 0, shieldsLeft: 0 };
  const name = data.settings.displayName.trim();

  const out: ReminderItem[] = [];
  // Ontem entra por causa das tarefas da madrugada, que contam no dia anterior.
  for (let i = -1; i < REMINDER_DAYS; i++) {
    const date = addDays(today, i);
    if (prefs.taskLead !== null) {
      out.push(...taskReminders(blocks, date, prefs.taskLead, (b) => Boolean(lookup(b.seriesId, date))));
    }
    if (i < 0) continue;
    if (prefs.morning) {
      const m = morningReminder(name, date, prefs.morning, blocks, agenda);
      if (m) out.push(m);
    }
    if (prefs.streak) {
      const s = streakReminder(date, prefs.streak, today, blocks, lookup, streak);
      if (s) out.push(s);
    }
  }
  const lastDay = addDays(today, REMINDER_DAYS - 1);
  out.push(...agendaReminders(agenda.filter((it) => it.date && it.date >= addDays(today, -1) && it.date <= lastDay), prefs.taskLead));

  return out
    .filter((r) => Date.parse(r.enviar_em) >= dayStart)
    .sort((a, b) => a.enviar_em.localeCompare(b.enviar_em) || a.chave.localeCompare(b.chave))
    .slice(0, MAX_REMINDERS);
}
