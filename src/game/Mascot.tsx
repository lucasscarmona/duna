import { memo } from 'react';
import type { MascotMood } from '../domain/mascot';
import { MASCOT_H, MASCOT_W, mascotRects } from './mascot';

interface Props {
  mood: MascotMood;
  className?: string;
  /** Balança de leve (respeita a opção de menos movimento). */
  bob?: boolean;
  label?: string;
}

/** Tâmara, o feneco mascote, em pixel art. */
export const Mascot = memo(function Mascot({ mood, className = '', bob = true, label }: Props) {
  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <svg
      viewBox={`0 0 ${MASCOT_W} ${MASCOT_H}`}
      className={`${bob ? 'animate-flutua' : ''} ${className}`}
      shapeRendering="crispEdges"
      {...a11y}
    >
      {mascotRects(mood).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
      ))}
    </svg>
  );
});
