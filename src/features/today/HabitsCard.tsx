import { Plus, Repeat } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { habitCount, habitsOn, habitStreak } from '../../domain/habits';
import { useHabits, useToday } from '../../store/hooks';
import { useData } from '../../store/store';
import { HabitTile } from '../habits/HabitTile';

/** Hábitos de hoje na tela Hoje (ou um convite curto, se ainda não há nenhum). */
export function HabitsCard() {
  const habits = useHabits();
  const logs = useData((d) => d.habitLogs);
  const today = useToday();
  const list = useMemo(() => habitsOn(habits, today), [habits, today]);

  if (!habits.length) {
    return (
      <section className="card flex flex-wrap items-center gap-3 p-4" aria-label="Hábitos">
        <Repeat size={20} className="shrink-0 text-ouro" aria-hidden="true" />
        <p className="min-w-[200px] flex-1 text-[14px] text-texto-2">
          <strong className="text-texto">Hábitos sem horário:</strong> beber água, ler, alongar. Marque com um toque e ganhe XP.
        </p>
        <Link
          to="/rotina?aba=habitos"
          className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-linha-forte px-3 text-[13px] font-semibold hover:bg-pedra-2"
        >
          <Plus size={15} aria-hidden="true" /> Criar hábito
        </Link>
      </section>
    );
  }
  if (!list.length) return null;

  const done = list.filter((h) => habitCount(logs, h.id, today) >= h.target).length;
  return (
    <section aria-labelledby="habitos-titulo" className="grid gap-2">
      <div className="flex items-baseline justify-between gap-3 px-1">
        <h2 id="habitos-titulo" className="eyebrow">
          Hábitos · {done} de {list.length}
        </h2>
        <Link to="/rotina?aba=habitos" className="text-[13px] text-texto-2 hover:text-texto">
          Editar
        </Link>
      </div>
      <ul className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
        {list.map((h) => (
          <HabitTile key={h.id} habit={h} date={today} count={habitCount(logs, h.id, today)} streak={habitStreak(h, logs, today)} />
        ))}
      </ul>
    </section>
  );
}
