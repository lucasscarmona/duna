import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Button, IconButton } from '../../components/ui/Button';
import { addMonths, inMonth, itemsByDate, monthGrid, monthOf, type YearMonth } from '../../domain/calendar';
import { AGENDA_TYPES } from '../../domain/constants';
import type { AgendaItem, AgendaType, ISODate } from '../../domain/types';
import { formatLongDate, WEEKDAY_SHORT, weekdayOrder } from '../../lib/dates';
import { AgendaRow } from './AgendaRow';

export const TYPE_COLORS: Record<AgendaType, string> = {
  compromisso: 'var(--color-brisa)',
  prova: 'var(--color-brasa)',
  projeto: 'var(--color-crepusculo)',
  entrega: 'var(--color-poente)',
  lembrete: 'var(--color-ouro)',
};

const monthName = (ym: YearMonth) => {
  const s = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(ym.year, ym.month - 1, 1)));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const dayLabel = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long', timeZone: 'UTC' });

interface Props {
  items: AgendaItem[];
  today: ISODate;
  weekStartsOn: 0 | 1;
  month: YearMonth;
  onMonth: (ym: YearMonth) => void;
  selected: ISODate;
  onSelect: (date: ISODate) => void;
  onOpen: (id: string) => void;
  onNew: (date: ISODate) => void;
}

function DayCell({
  date,
  items,
  outside,
  isToday,
  isSelected,
  onSelect,
}: {
  date: ISODate;
  items: AgendaItem[];
  outside: boolean;
  isToday: boolean;
  isSelected: boolean;
  onSelect: (date: ISODate) => void;
}) {
  const day = Number(date.slice(8));
  const open = items.filter((i) => !i.done);
  const label = `${dayLabel.format(new Date(`${date}T00:00:00Z`))}${isToday ? ', hoje' : ''}${
    items.length ? `, ${items.length} ${items.length === 1 ? 'item' : 'itens'}` : ''
  }`;
  return (
    <button
      type="button"
      onClick={() => onSelect(date)}
      aria-label={label}
      aria-pressed={isSelected}
      className={`flex min-h-14 min-w-0 flex-col items-stretch gap-1 rounded-lg border p-1 text-left transition-colors sm:min-h-[92px] sm:p-1.5 ${
        isSelected ? 'border-ouro/70 bg-ouro/10' : 'border-transparent hover:bg-pedra-2'
      } ${outside ? 'opacity-45' : ''}`}
    >
      <span
        className={`grid size-6 place-items-center self-center rounded-full text-[13px] font-semibold tabular-nums sm:self-start ${
          isToday ? 'bg-ouro text-tinta' : 'text-texto'
        }`}
      >
        {day}
      </span>
      {items.length > 0 && (
        <>
          {/* Celular: pontinhos por tipo */}
          <span className="flex flex-wrap justify-center gap-0.5 sm:hidden" aria-hidden="true">
            {items.slice(0, 3).map((i) => (
              <span key={i.id} className={`size-1.5 rounded-full ${i.done ? 'opacity-40' : ''}`} style={{ background: TYPE_COLORS[i.type] }} />
            ))}
            {items.length > 3 && <span className="text-[9px] leading-[6px] font-semibold text-texto-3">+</span>}
          </span>
          {/* Telas maiores: nomes */}
          <span className="hidden min-w-0 gap-0.5 sm:grid" aria-hidden="true">
            {items.slice(0, 2).map((i) => (
              <span
                key={i.id}
                className={`truncate rounded border-l-2 bg-pedra-2 px-1 py-px text-[11px] leading-[15px] ${i.done ? 'text-texto-3 line-through' : 'text-texto-2'}`}
                style={{ borderColor: TYPE_COLORS[i.type] }}
              >
                {i.time ? `${i.time} ` : ''}
                {i.title}
              </span>
            ))}
            {items.length > 2 && <span className="px-1 text-[11px] text-texto-3">+{items.length - 2} mais</span>}
          </span>
        </>
      )}
      {open.length === 0 && items.length > 0 && <span className="sr-only">tudo concluído</span>}
    </button>
  );
}

/** Calendário do mês com os itens da agenda e a lista do dia escolhido. */
export function MonthView({ items, today, weekStartsOn, month, onMonth, selected, onSelect, onOpen, onNew }: Props) {
  const grid = useMemo(() => monthGrid(month, weekStartsOn), [month, weekStartsOn]);
  const byDate = useMemo(() => itemsByDate(items), [items]);
  const dayItems = byDate.get(selected) ?? [];
  const undated = items.filter((i) => !i.date && !i.done).length;
  const todayMonth = monthOf(today);
  const onTodayMonth = todayMonth.year === month.year && todayMonth.month === month.month;
  const usedTypes = AGENDA_TYPES.filter((t) => items.some((i) => i.type === t.id && i.date && inMonth(i.date, month)));

  const go = (n: number) => {
    const ym = addMonths(month, n);
    onMonth(ym);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <section className="card grid gap-3 p-2 sm:p-3" aria-label="Calendário do mês">
        <div className="flex items-center gap-2 px-1 pt-1">
          <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold" aria-live="polite">
            {monthName(month)}
          </h2>
          {!onTodayMonth && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onMonth(todayMonth);
                onSelect(today);
              }}
            >
              Hoje
            </Button>
          )}
          <IconButton label="Mês anterior" size="sm" onClick={() => go(-1)}>
            <ChevronLeft size={18} />
          </IconButton>
          <IconButton label="Próximo mês" size="sm" onClick={() => go(1)}>
            <ChevronRight size={18} />
          </IconButton>
        </div>
        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {weekdayOrder(weekStartsOn).map((wd) => (
            <span key={wd} className="pb-1 text-center text-[11.5px] font-semibold tracking-wide text-texto-3 uppercase" aria-hidden="true">
              {WEEKDAY_SHORT[wd]}
            </span>
          ))}
          {grid.map((date) => (
            <DayCell
              key={date}
              date={date}
              items={byDate.get(date) ?? []}
              outside={!inMonth(date, month)}
              isToday={date === today}
              isSelected={date === selected}
              onSelect={onSelect}
            />
          ))}
        </div>
        {usedTypes.length > 0 && (
          <ul className="flex flex-wrap gap-x-3 gap-y-1 px-1 pb-1 text-[12px] text-texto-3" aria-label="Legenda">
            {usedTypes.map((t) => (
              <li key={t.id} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: TYPE_COLORS[t.id] }} aria-hidden="true" />
                {t.name}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-2" aria-labelledby="dia-escolhido">
        <h2 id="dia-escolhido" className="eyebrow px-1">
          {selected === today ? 'Hoje · ' : ''}
          {formatLongDate(selected)}
        </h2>
        {dayItems.length ? (
          <ul className="grid gap-2">
            {dayItems.map((item) => (
              <AgendaRow key={item.id} item={item} today={today} onOpen={onOpen} />
            ))}
          </ul>
        ) : (
          <p className="card p-4 text-[14px] text-texto-2">Nada marcado neste dia.</p>
        )}
        <Button icon={<Plus size={17} />} onClick={() => onNew(selected)}>
          Novo item neste dia
        </Button>
        {undated > 0 && (
          <p className="px-1 text-[12.5px] text-texto-3">
            {undated === 1 ? '1 item sem data não aparece' : `${undated} itens sem data não aparecem`} no calendário; veja na lista.
          </p>
        )}
      </section>
    </div>
  );
}
