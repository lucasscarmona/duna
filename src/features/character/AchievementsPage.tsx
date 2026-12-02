import { Gem } from 'lucide-react';
import { useMemo } from 'react';
import { Page } from '../../components/layout/AppShell';
import { ProgressBar } from '../../components/ui/controls';
import { ACHIEVEMENT_GROUPS, type AchievementState } from '../../domain/achievements';
import { formatShortDate, toISODate } from '../../lib/dates';
import { useAchievements } from '../../store/hooks';
import { useData } from '../../store/store';
import { AchievementBadge, TIER_COLORS, TIER_NAMES } from './AchievementBadge';
import { CharacterTabs } from './CharacterTabs';

const nf = new Intl.NumberFormat('pt-BR');

function AchievementCard({ state }: { state: AchievementState }) {
  const { achievement: a, value, unlocked, unlockedAt } = state;
  const shown = Math.min(value, a.target);
  const unit = a.unit ? ` ${a.unit}` : '';
  return (
    <li className={`card flex items-start gap-3 p-3 ${unlocked ? '' : 'bg-pedra/60'}`}>
      <AchievementBadge icon={a.icon} tier={a.tier} unlocked={unlocked} />
      <div className="grid min-w-0 flex-1 gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h3 className={`text-[14.5px] font-semibold ${unlocked ? '' : 'text-texto-2'}`}>{a.name}</h3>
          <span className="text-[11.5px] font-medium" style={{ color: unlocked ? TIER_COLORS[a.tier] : 'var(--color-texto-3)' }}>
            {TIER_NAMES[a.tier]}
          </span>
        </div>
        <p className="text-[13px] text-texto-2">{a.description}</p>
        {unlocked ? (
          <p className="flex flex-wrap items-center gap-x-2 text-[12.5px] text-texto-3">
            <span className="inline-flex items-center gap-1 font-game text-ouro">
              <Gem size={12} aria-hidden="true" />+{a.amber}
            </span>
            {unlockedAt && <span>Desbloqueada em {formatShortDate(toISODate(new Date(unlockedAt)))}</span>}
          </p>
        ) : (
          <div className="grid gap-1">
            <ProgressBar value={shown / a.target} color="var(--color-texto-3)" className="h-1.5" label={`Progresso de ${a.name}`} />
            <p className="flex justify-between gap-2 text-[12px] text-texto-3">
              <span>
                {nf.format(shown)}
                {unit} de {nf.format(a.target)}
                {unit}
              </span>
              <span className="inline-flex items-center gap-1">
                <Gem size={11} aria-hidden="true" />+{a.amber}
              </span>
            </p>
          </div>
        )}
      </div>
    </li>
  );
}

export function AchievementsPage() {
  const name = useData((d) => d.character.name);
  const states = useAchievements();
  const unlocked = states.filter((s) => s.unlocked);
  const earned = unlocked.reduce((sum, s) => sum + s.achievement.amber, 0);

  const groups = useMemo(
    () =>
      ACHIEVEMENT_GROUPS.map((g) => ({
        ...g,
        // Desbloqueadas primeiro; entre as bloqueadas, as mais perto de sair.
        items: states
          .filter((s) => s.achievement.group === g.id)
          .sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || b.value / b.achievement.target - a.value / a.achievement.target),
      })),
    [states],
  );

  return (
    <Page title="Conquistas" subtitle={name}>
      <CharacterTabs />
      <section className="card mb-6 grid gap-3 p-4" aria-label="Resumo das conquistas">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[15px]">
            <span className="font-game text-[24px] text-ouro">{unlocked.length}</span>
            <span className="text-texto-2"> de {states.length} conquistas</span>
          </p>
          <p className="inline-flex items-center gap-1 text-[13.5px] text-texto-2">
            <Gem size={14} className="text-ouro" aria-hidden="true" />
            {nf.format(earned)} Âmbar ganhos com elas
          </p>
        </div>
        <ProgressBar value={unlocked.length / states.length} color="var(--color-ouro)" className="h-2" label="Conquistas desbloqueadas" />
        <p className="text-[13px] text-texto-3">Conquista desbloqueada não se perde. Cada uma rende Âmbar uma vez só.</p>
      </section>

      <div className="grid gap-6">
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`grupo-${g.id}`} className="grid gap-2.5">
            <h2 id={`grupo-${g.id}`} className="eyebrow px-1">
              {g.name} · {g.items.filter((s) => s.unlocked).length}/{g.items.length}
            </h2>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {g.items.map((s) => (
                <AchievementCard key={s.achievement.id} state={s} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}
