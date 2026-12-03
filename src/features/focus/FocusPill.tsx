import { Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { colorHex } from '../../domain/constants';
import { formatClock, remainingMs } from '../../domain/focus';
import { cssVars } from '../../lib/style';
import { isActive, useFocus, useFocusClock } from './focusStore';

/** Lembrete flutuante de que há um foco rodando (fora da tela do foco). */
export function FocusPill() {
  const run = useFocus((s) => s.run);
  const now = useFocusClock();
  if (!isActive(run)) return null;
  const ready = run.phase === 'pronto';
  const paused = run.pausedAt !== null;
  const text = ready ? 'Pausa encerrada' : `${run.phase === 'foco' ? 'Foco' : 'Pausa'} ${formatClock(remainingMs(run, now))}${paused ? ' (pausado)' : ''}`;
  return (
    <Link
      to="/foco"
      aria-label={`${text}. Abrir o modo foco`}
      className="fixed right-4 bottom-[calc(84px+env(safe-area-inset-bottom))] z-40 inline-flex h-11 items-center gap-2 rounded-full border border-[color-mix(in_srgb,var(--c)_55%,var(--color-linha))] bg-pedra-2 px-4 text-[14px] font-semibold shadow-[0_10px_24px_-10px_rgb(0_0_0/0.7)] lg:bottom-6"
      style={cssVars({ '--c': run.phase === 'foco' ? colorHex(run.color) : 'var(--color-oasis)' })}
    >
      <Timer size={17} className="text-[var(--c)]" aria-hidden="true" />
      <span className="tabular-nums">{text}</span>
    </Link>
  );
}
