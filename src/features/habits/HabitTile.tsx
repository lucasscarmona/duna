import { Check, Flame, Minus } from 'lucide-react';
import { TaskIcon } from '../../components/icons';
import { IconButton } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/controls';
import { useXpFloats, XpFloats } from '../../components/ui/feedback';
import { colorHex } from '../../domain/constants';
import type { Habit, ISODate } from '../../domain/types';
import { cssVars } from '../../lib/style';
import { bumpHabit, type HabitResult } from '../../store/actions';
import { toast } from '../../store/toasts';

/** Um toque no hábito, com aviso quando o dia não aceita mais. */
export function tapHabit(habit: Habit, date: ISODate, delta: 1 | -1 = 1): HabitResult {
  const r = bumpHabit(habit.id, date, delta);
  if (!r.ok && r.message) toast(r.message, { tone: 'error' });
  return r;
}

/** Hábito do dia na tela Hoje: toque para marcar (ou somar mais uma vez). */
export function HabitTile({ habit, date, count, streak }: { habit: Habit; date: ISODate; count: number; streak: number }) {
  const { floats, spawn } = useXpFloats();
  const hex = colorHex(habit.color);
  const done = count >= habit.target;
  const multi = habit.target > 1;
  const status = multi ? `${count} de ${habit.target}` : done ? 'Feito' : 'Tocar para marcar';
  const label = multi
    ? `${habit.title}: ${count} de ${habit.target}.${done ? ' Meta do dia cumprida.' : ' Tocar para somar um.'}`
    : `${habit.title}${done ? ', feito' : ''}`;

  return (
    <li className="relative">
      <div className={`card flex h-full items-center gap-1 p-2 pl-2.5 ${done ? 'border-[color-mix(in_srgb,var(--c)_45%,var(--color-linha))]' : ''}`} style={cssVars({ '--c': hex })}>
        <button
          type="button"
          {...(multi ? { 'aria-label': label } : { role: 'checkbox', 'aria-checked': done, 'aria-label': label })}
          onClick={() => spawn(tapHabit(habit, date).xp)}
          disabled={multi && done}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 text-left disabled:cursor-default"
        >
          <span
            className="grid size-10 shrink-0 place-items-center rounded-xl transition-colors"
            style={{ background: done ? hex : `color-mix(in srgb, ${hex} 16%, transparent)` }}
          >
            {done ? <Check size={19} strokeWidth={3} className="text-tinta" aria-hidden="true" /> : <TaskIcon id={habit.icon} size={19} className="text-[var(--c)]" />}
          </span>
          <span className="grid min-w-0 flex-1 gap-1">
            <span className={`truncate text-[14px] font-medium ${done ? 'text-texto-2' : ''}`}>{habit.title}</span>
            {multi && !done ? (
              <span className="flex items-center gap-2">
                <ProgressBar value={count / habit.target} color={hex} className="h-1.5 flex-1" />
                <span className="text-[12px] text-texto-3 tabular-nums">{status}</span>
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-[12px] text-texto-3">
                {status}
                {streak > 1 && (
                  <span className="inline-flex items-center gap-0.5 text-poente" title={`${streak} dias seguidos`}>
                    <Flame size={12} aria-hidden="true" />
                    {streak}
                    <span className="sr-only"> dias seguidos</span>
                  </span>
                )}
              </span>
            )}
          </span>
        </button>
        {multi && count > 0 && (
          <IconButton label={`Tirar uma vez de ${habit.title}`} size="sm" onClick={() => spawn(tapHabit(habit, date, -1).xp)}>
            <Minus size={16} />
          </IconButton>
        )}
      </div>
      <XpFloats floats={floats} />
    </li>
  );
}
