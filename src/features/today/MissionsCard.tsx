import { Check, ChevronRight, Target } from 'lucide-react';
import { useId, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ProgressBar } from '../../components/ui/controls';
import { MISSION_BONUS, missionContext, missionStates, type MissionState } from '../../domain/missions';
import type { Mission } from '../../domain/types';
import { useToday } from '../../store/hooks';
import { useDuna } from '../../store/store';

function progressText(m: Mission, progress: number): string {
  const p = Math.min(progress, m.target);
  if (m.unit === '%') return `${p}% de ${m.target}%`;
  if (m.unit === 'min') return `${p} de ${m.target} min`;
  return `${p} de ${m.target}`;
}

/** Para onde a missão leva (quando a ação fica em outra tela). */
function linkOf(m: Mission): { to: string; label: string } | null {
  if (m.kind === 'foco') return { to: '/foco', label: 'Começar' };
  if (m.kind === 'agenda' || m.kind === 'etapas') return { to: '/agenda', label: 'Agenda' };
  return null;
}

function MissionRow({ state }: { state: MissionState }) {
  const { mission: m, progress, done } = state;
  const link = !done ? linkOf(m) : null;
  return (
    <li className="flex items-center gap-3 border-t border-linha py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-full border-2 ${done ? 'border-oasis bg-oasis text-tinta' : 'border-linha-forte text-texto-3'}`}
        aria-hidden="true"
      >
        {done ? <Check size={15} strokeWidth={3} /> : <Target size={14} />}
      </span>
      <div className="grid min-w-0 flex-1 gap-1">
        <p className={`text-[14px] leading-snug ${done ? 'text-texto-2 line-through decoration-texto-3' : 'font-medium'}`}>
          {m.title}
          <span className="sr-only">{done ? ' (cumprida)' : `: ${progressText(m, progress)}`}</span>
        </p>
        {!done && m.target > 1 && (
          <span className="flex items-center gap-2" aria-hidden="true">
            <ProgressBar value={Math.min(1, progress / m.target)} color="var(--color-oasis)" className="h-1.5 flex-1" />
            <span className="text-[12px] text-texto-3 tabular-nums">{progressText(m, progress)}</span>
          </span>
        )}
      </div>
      {link ? (
        <Link to={link.to} className="inline-flex shrink-0 items-center gap-0.5 text-[12.5px] font-semibold text-ouro hover:text-ouro-claro">
          {link.label}
          <ChevronRight size={14} aria-hidden="true" />
        </Link>
      ) : null}
      <span className={`w-12 shrink-0 text-right text-[12.5px] font-semibold tabular-nums ${done ? 'text-texto-3' : 'text-ouro'}`}>
        +{m.amber} ◆<span className="sr-only"> Âmbar</span>
      </span>
    </li>
  );
}

/** As três missões do dia, com o progresso de cada uma. */
export function MissionsCard({ className = '' }: { className?: string }) {
  const titleId = useId();
  const today = useToday();
  const data = useDuna((s) => s.data);
  const day = data.missions[today];
  const states = useMemo(() => missionStates(day, missionContext(data, today)), [day, data, today]);
  if (!states.length) return null;
  const done = states.filter((s) => s.done).length;
  const all = done === states.length;

  return (
    <section className={`card grid gap-3 p-4 ${className}`} aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={titleId} className="flex items-center gap-2 text-[15px] font-semibold">
          <Target size={17} className="text-poente" aria-hidden="true" /> Missões do dia
        </h2>
        <span className={`font-game text-[14px] ${all ? 'text-oasis' : 'text-texto-2'}`}>
          {done}/{states.length}
        </span>
      </div>
      <ul className="grid">
        {states.map((s) => (
          <MissionRow key={s.mission.key} state={s} />
        ))}
      </ul>
      <p className={`text-[12.5px] ${all ? 'font-semibold text-oasis' : 'text-texto-3'}`}>
        {all
          ? `Todas cumpridas! Bônus de +${MISSION_BONUS.amber} Âmbar e +${MISSION_BONUS.xp} XP garantido.`
          : `Cumpra ${states.length === 1 ? 'a missão' : `as ${states.length}`} para ganhar +${MISSION_BONUS.amber} Âmbar e +${MISSION_BONUS.xp} XP de bônus.`}
      </p>
    </section>
  );
}
