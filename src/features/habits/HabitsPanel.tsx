import { Check, Flame, PencilLine, Plus, Repeat } from 'lucide-react';
import { useMemo, useState } from 'react';
import { TaskIcon } from '../../components/icons';
import { Button, IconButton } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/feedback';
import { colorHex } from '../../domain/constants';
import { HABIT_SUGGESTIONS, habitCount, habitOn, habitStreak, type HabitSuggestion } from '../../domain/habits';
import { canCheck } from '../../domain/tracking';
import type { Habit, HabitLog, ISODate } from '../../domain/types';
import { addDays, isoWeekday, WEEKDAY_INITIAL, WEEKDAY_LONG, WEEKDAY_SHORT, weekdayOrder } from '../../lib/dates';
import { cssVars } from '../../lib/style';
import { useHabits, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { HabitEditor } from './HabitEditor';
import { tapHabit } from './HabitTile';

function daysLabel(habit: Habit, weekStartsOn: 0 | 1): string {
  if (habit.days.length === 7) return 'todos os dias';
  const order = weekdayOrder(weekStartsOn).filter((d) => habit.days.includes(d));
  if (order.length === 5 && !habit.days.includes(6) && !habit.days.includes(7)) return 'de segunda a sexta';
  return order.map((d) => WEEKDAY_SHORT[d].toLowerCase()).join(', ');
}

/** Os últimos 7 dias do hábito. Hoje e ontem dá para marcar daqui. */
function WeekStrip({ habit, logs, today }: { habit: Habit; logs: Record<string, HabitLog>; today: ISODate }) {
  const hex = colorHex(habit.color);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label="Últimos 7 dias">
      {dates.map((date) => {
        const wd = isoWeekday(date);
        const scheduled = habitOn(habit, date);
        const count = habitCount(logs, habit.id, date);
        const done = count >= habit.target;
        const editable = scheduled && canCheck(date, today);
        const state = !scheduled ? 'sem hábito' : done ? 'feito' : count > 0 ? `${count} de ${habit.target}` : 'não feito';
        const label = `${date === today ? 'Hoje' : WEEKDAY_LONG[wd]}: ${state}`;
        const cell = (
          <span
            className={`grid h-8 place-items-center rounded-lg border text-[11px] font-semibold ${
              !scheduled ? 'border-transparent text-texto-3/50' : done ? 'border-transparent text-tinta' : 'border-linha text-texto-3'
            }`}
            style={
              done
                ? { background: hex }
                : count > 0
                  ? { background: `linear-gradient(to top, color-mix(in srgb, ${hex} 45%, transparent) ${(count / habit.target) * 100}%, transparent 0)` }
                  : undefined
            }
          >
            {done ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : scheduled ? WEEKDAY_INITIAL[wd] : '·'}
          </span>
        );
        return (
          <li key={date} className="grid gap-1 text-center">
            <span className={`text-[10.5px] ${date === today ? 'font-semibold text-ouro' : 'text-texto-3'}`} aria-hidden="true">
              {date === today ? 'hoje' : WEEKDAY_SHORT[wd].toLowerCase()}
            </span>
            {editable ? (
              <button type="button" aria-label={`${label}. Tocar para ${done && habit.target === 1 ? 'desmarcar' : 'marcar'}`} onClick={() => tapHabit(habit, date)} className="rounded-lg">
                {cell}
              </button>
            ) : (
              <span role="img" aria-label={label}>
                {cell}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Aba "Hábitos" da rotina: lista, últimos 7 dias e edição. */
export function HabitsPanel() {
  const habits = useHabits();
  const logs = useData((d) => d.habitLogs);
  const weekStartsOn = useData((d) => d.settings.weekStartsOn);
  const today = useToday();
  const [editing, setEditing] = useState<{ id: string | null; preset?: HabitSuggestion } | null>(null);
  const streaks = useMemo(() => new Map(habits.map((h) => [h.id, habitStreak(h, logs, today)])), [habits, logs, today]);

  return (
    <div className="grid gap-4">
      {habits.length === 0 ? (
        <EmptyState
          icon={<Repeat size={22} />}
          title="Hábitos sem horário"
          action={
            <div className="grid justify-items-center gap-3">
              <div className="flex flex-wrap justify-center gap-1.5">
                {HABIT_SUGGESTIONS.map((s) => (
                  <button
                    key={s.title}
                    type="button"
                    onClick={() => setEditing({ id: null, preset: s })}
                    className="inline-flex items-center gap-1.5 rounded-full border border-linha px-3 py-1.5 text-[13px] text-texto-2 transition-colors hover:border-linha-forte hover:text-texto"
                  >
                    <TaskIcon id={s.icon} size={14} className="text-ouro" />
                    {s.title}
                  </button>
                ))}
              </div>
              <Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing({ id: null })}>
                Criar hábito
              </Button>
            </div>
          }
        >
          Coisas do dia que não têm hora marcada: beber água, ler, alongar. Cada um aparece na tela Hoje para marcar com um toque.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13.5px] text-texto-2">Toque nos dias de hoje e de ontem para marcar. Cumprir a meta do dia rende XP.</p>
            <Button variant="primary" icon={<Plus size={18} />} onClick={() => setEditing({ id: null })}>
              Novo hábito
            </Button>
          </div>
          <ul className="grid gap-3 md:grid-cols-2">
            {habits.map((h) => {
              const streak = streaks.get(h.id) ?? 0;
              return (
                <li key={h.id} className="card grid gap-3 p-4" style={cssVars({ '--c': colorHex(h.color) })}>
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--c)_16%,transparent)] text-[var(--c)]">
                      <TaskIcon id={h.icon} size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{h.title}</p>
                      <p className="text-[12.5px] text-texto-3">
                        {h.target === 1 ? '1 vez' : `${h.target} vezes`} · {daysLabel(h, weekStartsOn)}
                      </p>
                    </div>
                    {streak > 0 && (
                      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-poente" title="Dias seguidos">
                        <Flame size={15} aria-hidden="true" />
                        {streak}
                        <span className="sr-only">{streak === 1 ? 'dia seguido' : 'dias seguidos'}</span>
                      </span>
                    )}
                    <IconButton label={`Editar ${h.title}`} size="sm" onClick={() => setEditing({ id: h.id })}>
                      <PencilLine size={17} />
                    </IconButton>
                  </div>
                  <WeekStrip habit={h} logs={logs} today={today} />
                </li>
              );
            })}
          </ul>
        </>
      )}

      {editing && <HabitEditor habitId={editing.id} preset={editing.preset} onClose={() => setEditing(null)} />}
    </div>
  );
}
