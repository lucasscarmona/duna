import { addDays, isoWeekday } from '../lib/dates';
import { agendaTypeName, categoryName } from './constants';
import { DAY_MIN } from './routine';
import type { AgendaItem, ISODate, Priority, RoutineBlock, Weekday } from './types';

/*
 * Exporta agenda e rotina num arquivo .ics (RFC 5545), para importar no Google
 * Agenda, no Calendário da Apple ou no Outlook. Os horários vão sem fuso
 * ("hora local"), do jeito que aparecem no Duna.
 */

export interface IcsOptions {
  agenda: AgendaItem[];
  blocks: RoutineBlock[];
  /** Carimbo de quando o arquivo foi gerado. */
  now: Date;
  /** Hoje (dia lógico): a rotina só vai a partir das versões que ainda valem. */
  today: ISODate;
  includeAgenda: boolean;
  includeRoutine: boolean;
  includeDone: boolean;
}

const BYDAY: Record<Weekday, string> = { 1: 'MO', 2: 'TU', 3: 'WE', 4: 'TH', 5: 'FR', 6: 'SA', 7: 'SU' };
/** Prioridade no padrão do iCalendar: 1 = mais alta, 9 = mais baixa. */
const ICS_PRIORITY: Record<Priority, number> = { 1: 9, 2: 5, 3: 3, 4: 1 };

const pad = (n: number) => String(n).padStart(2, '0');
const icsDate = (iso: ISODate) => iso.replaceAll('-', '');
const icsLocal = (iso: ISODate, min: number) => `${icsDate(iso)}T${pad(Math.floor(min / 60))}${pad(min % 60)}00`;
const icsUtc = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** Escapa texto: barra invertida, ponto e vírgula, vírgula e quebras de linha. */
export function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Dobra linhas com mais de 75 bytes (sem cortar um caractere ao meio). */
export function foldLine(line: string): string {
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    // A primeira linha cabe 75 bytes; as seguintes, 74 (o espaço do começo conta).
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const durationOf = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `PT${h ? `${h}H` : ''}${m || !h ? `${m}M` : ''}`;
};

function agendaEvent(item: AgendaItem, stamp: string): string[] {
  if (!item.date) return [];
  const lines = ['BEGIN:VEVENT', `UID:${item.id}@meuduna.com`, `DTSTAMP:${stamp}`];
  if (item.time) {
    const [h, m] = item.time.split(':').map(Number);
    lines.push(`DTSTART:${icsLocal(item.date, h * 60 + m)}`, `DURATION:${durationOf(item.type === 'lembrete' ? 30 : 60)}`);
  } else {
    lines.push(`DTSTART;VALUE=DATE:${icsDate(item.date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(item.date, 1))}`, 'TRANSP:TRANSPARENT');
  }
  lines.push(`SUMMARY:${escapeText(item.title)}`, `CATEGORIES:${escapeText(agendaTypeName(item.type))}`, `PRIORITY:${ICS_PRIORITY[item.priority]}`);
  const desc: string[] = [];
  if (item.notes.trim()) desc.push(item.notes.trim());
  if (item.subtasks.length) desc.push(item.subtasks.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.title}`).join('\n'));
  if (item.done) desc.push('Concluído no Duna.');
  if (desc.length) lines.push(`DESCRIPTION:${escapeText(desc.join('\n\n'))}`);
  lines.push('END:VEVENT');
  return lines;
}

/** Primeiro dia, a partir de `from`, que cai num dos dias da semana. */
function firstOccurrence(from: ISODate, days: Weekday[]): ISODate {
  let d = from;
  for (let i = 0; i < 7 && !days.includes(isoWeekday(d)); i++) d = addDays(d, 1);
  return d;
}

function routineEvent(block: RoutineBlock, stamp: string): string[] {
  if (!block.days.length) return [];
  const first = firstOccurrence(block.validFrom, block.days);
  if (block.validTo && first > block.validTo) return [];
  // Tarefa da madrugada: conta no dia escolhido, mas acontece no dia seguinte.
  const late = block.startMin >= DAY_MIN;
  const startDate = late ? addDays(first, 1) : first;
  const startMin = late ? block.startMin - DAY_MIN : block.startMin;
  const days = [...block.days].sort((a, b) => a - b).map((d) => BYDAY[late ? (((d % 7) + 1) as Weekday) : d]);
  let rule = `RRULE:FREQ=WEEKLY;BYDAY=${days.join(',')}`;
  if (block.validTo) rule += `;UNTIL=${icsDate(late ? addDays(block.validTo, 1) : block.validTo)}T235959`;
  return [
    'BEGIN:VEVENT',
    `UID:${block.id}@meuduna.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsLocal(startDate, startMin)}`,
    `DURATION:${durationOf(block.durationMin)}`,
    rule,
    `SUMMARY:${escapeText(block.title)}`,
    `CATEGORIES:${escapeText(categoryName(block.category))}`,
    `DESCRIPTION:${escapeText(block.notes.trim() ? `${block.notes.trim()}\n\nRotina do Duna.` : 'Rotina do Duna.')}`,
    'END:VEVENT',
  ];
}

/** O que entraria no arquivo, para mostrar antes de exportar. */
export function icsCounts(opts: Omit<IcsOptions, 'now'>): { agenda: number; routine: number } {
  return {
    agenda: opts.includeAgenda ? exportableAgenda(opts).length : 0,
    routine: opts.includeRoutine ? exportableBlocks(opts).length : 0,
  };
}

function exportableAgenda({ agenda, includeDone }: Pick<IcsOptions, 'agenda' | 'includeDone'>): AgendaItem[] {
  return agenda.filter((i) => !i.deletedAt && i.date && (includeDone || !i.done));
}

/** Versões da rotina que ainda valem hoje ou começam depois. */
function exportableBlocks({ blocks, today }: Pick<IcsOptions, 'blocks' | 'today'>): RoutineBlock[] {
  return blocks.filter((b) => !b.deletedAt && b.days.length > 0 && (b.validTo === null || b.validTo >= today));
}

export function buildIcs(opts: IcsOptions): string {
  const stamp = icsUtc(opts.now);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Duna//meuduna.com//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Duna',
  ];
  if (opts.includeAgenda) for (const item of exportableAgenda(opts)) lines.push(...agendaEvent(item, stamp));
  if (opts.includeRoutine) for (const block of exportableBlocks(opts)) lines.push(...routineEvent(block, stamp));
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
