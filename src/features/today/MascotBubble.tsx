import { useMemo } from 'react';
import { habitsDoneOn } from '../../domain/habits';
import { MASCOT_NAME, mascotSay, type MascotTask } from '../../domain/mascot';
import { missionContext, missionStates } from '../../domain/missions';
import type { DayStats } from '../../domain/tracking';
import { Mascot } from '../../game/Mascot';
import { useToday } from '../../store/hooks';
import { useDuna } from '../../store/store';

interface Props {
  minute: number;
  stats: DayStats;
  current: MascotTask | null;
  next: MascotTask | null;
  hasRoutine: boolean;
}

/** Tâmara comenta o dia: humor e uma frase curta. */
export function MascotBubble({ minute, stats, current, next, hasRoutine }: Props) {
  const today = useToday();
  const data = useDuna((s) => s.data);
  const say = useMemo(() => {
    const states = missionStates(data.missions[today], missionContext(data, today));
    return mascotSay({
      minute,
      stats,
      current,
      next,
      hasRoutine,
      missions: { done: states.filter((s) => s.done).length, total: states.length },
      habits: habitsDoneOn(data.habits, data.habitLogs, today),
    });
  }, [data, today, minute, stats, current, next, hasRoutine]);

  return (
    <div className="flex items-end gap-2">
      <Mascot mood={say.mood} className="-mb-1 size-[60px] shrink-0" />
      <p className="relative mb-2 min-w-0 flex-1 rounded-2xl rounded-bl-[4px] border border-linha bg-pedra-2 px-3 py-2 text-[14px] leading-snug">
        <span className="sr-only">{MASCOT_NAME} diz: </span>
        {say.message}
      </p>
    </div>
  );
}
