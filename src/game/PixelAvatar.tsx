import { memo, useMemo } from 'react';
import type { CharacterLook } from '../domain/types';
import { renderAvatar, type AvatarVariant } from './render';

interface Props {
  look: CharacterLook;
  /** full: corpo inteiro · bust: rosto e ombros · scene: no deserto */
  variant?: AvatarVariant;
  className?: string;
  label?: string;
}

export const PixelAvatar = memo(function PixelAvatar({ look, variant = 'full', className, label }: Props) {
  const { viewBox, rects } = useMemo(() => renderAvatar(look, variant), [look, variant]);
  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };
  return (
    <svg viewBox={viewBox} className={className} shapeRendering="crispEdges" {...a11y}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} opacity={r.opacity} />
      ))}
    </svg>
  );
});
