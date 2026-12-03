import { Flame } from 'lucide-react';
import { useMemo } from 'react';
import { ProgressBar } from '../../components/ui/controls';
import { challengeType, formatChallengeValue, type Challenge, type RankedEntry, type SocialCard } from '../../domain/social';
import { safeLook } from '../../game/look';
import { PixelAvatar } from '../../game/PixelAvatar';

export function FriendAvatar({ card, className = 'size-10', variant = 'bust' }: { card: Pick<SocialCard, 'visual' | 'nome'>; className?: string; variant?: 'bust' | 'scene' }) {
  const look = useMemo(() => safeLook(card.visual), [card.visual]);
  return <PixelAvatar look={look} variant={variant} className={`shrink-0 rounded-xl ${className}`} />;
}

export const pctText = (pct: number | null) => (pct === null ? '–' : `${Math.round(pct * 100)}%`);

const MEDAL: Record<number, string> = {
  1: 'bg-ouro/15 text-ouro border-ouro/40',
  2: 'bg-texto-2/10 text-texto border-linha-forte',
  3: 'bg-terracota/15 text-terracota border-terracota/40',
};

function Position({ position }: { position: number | null }) {
  if (position === null) return <span className="grid size-8 place-items-center text-[13px] text-texto-3" aria-label="Sem posição">–</span>;
  return (
    <span
      className={`grid size-8 place-items-center rounded-lg border font-game text-[15px] ${MEDAL[position] ?? 'border-transparent text-texto-2'}`}
      aria-label={`${position}º lugar`}
    >
      {position}
    </span>
  );
}

export function RankingRow({ entry, onOpen }: { entry: RankedEntry; onOpen: () => void }) {
  const done = entry.bons === 1 ? '1 dia de 70%' : `${entry.bons} dias de 70%`;
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={`grid w-full grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors ${
          entry.eu ? 'border-ouro/35 bg-ouro/6 hover:bg-ouro/10' : 'border-linha bg-pedra hover:border-linha-forte'
        }`}
      >
        <Position position={entry.position} />
        <FriendAvatar card={entry} />
        <span className="grid min-w-0 gap-1">
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="truncate text-[14.5px] font-semibold">{entry.nome}</span>
            {entry.eu && <span className="shrink-0 text-[12px] text-ouro">você</span>}
          </span>
          <span className="flex items-center gap-2 text-[12px] text-texto-3">
            <span className="font-game text-[12.5px] text-crepusculo-claro">NV {entry.nivel}</span>
            {(entry.sequencia ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5 text-poente" title="Sequência de dias">
                <Flame size={12} aria-hidden="true" />
                {entry.sequencia}
              </span>
            )}
            <span className="truncate">{entry.pct === null ? 'sem rotina na semana' : done}</span>
          </span>
          {entry.pct !== null && <ProgressBar value={entry.pct} className="h-1.5" color={entry.eu ? 'var(--color-ouro)' : undefined} />}
        </span>
        <span className={`font-game text-[20px] leading-none ${entry.pct === null ? 'text-texto-3' : 'text-texto'}`}>{pctText(entry.pct)}</span>
      </button>
    </li>
  );
}

/** Rosto dos participantes, um sobre o outro. */
export function MemberStack({ members, max = 5 }: { members: Challenge['membros']; max?: number }) {
  const shown = members.slice(0, max);
  const rest = members.length - shown.length;
  return (
    <span className="flex items-center">
      {shown.map((m) => (
        <span key={m.codigo} className="-ml-2 first:ml-0 rounded-[10px] ring-2 ring-pedra" title={m.nome}>
          <FriendAvatar card={m} className={`size-7 ${m.aceito ? '' : 'opacity-50'}`} />
        </span>
      ))}
      {rest > 0 && <span className="ml-1.5 text-[12px] text-texto-3">+{rest}</span>}
    </span>
  );
}

export function ChallengeProgress({ challenge, total }: { challenge: Challenge; total: number }) {
  const type = challengeType(challenge.tipo);
  const pct = Math.min(1, total / challenge.meta);
  return (
    <div className="grid gap-1.5">
      <ProgressBar value={pct} className="h-2.5" color={pct >= 1 ? 'var(--color-oasis)' : 'var(--color-crepusculo)'} label={`Progresso de ${challenge.titulo}`} />
      <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
        <span className="text-texto-2">
          <strong className="font-semibold text-texto">
            {challenge.tipo === 'foco' ? formatChallengeValue('foco', total) : Math.round(total).toLocaleString('pt-BR')}
          </strong>{' '}
          de {formatChallengeValue(challenge.tipo, challenge.meta)}
        </span>
        <span className="shrink-0 text-texto-3">{type.name}</span>
      </div>
    </div>
  );
}
