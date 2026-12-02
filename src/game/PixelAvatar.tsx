import { memo, useMemo } from 'react';
import type { CharacterLook } from '../domain/types';
import { GROUND, SCENE, SCENE_H, SCENE_W, SPRITE_H, spritePalette, spriteRows, toRects } from './sprites';

interface Props {
  look: CharacterLook;
  /** full: corpo inteiro · bust: rosto e ombros · scene: no deserto */
  variant?: 'full' | 'bust' | 'scene';
  className?: string;
  label?: string;
}

export const PixelAvatar = memo(function PixelAvatar({ look, variant = 'full', className, label }: Props) {
  const rows = useMemo(() => spriteRows(look.hairStyle), [look.hairStyle]);
  const palette = useMemo(() => spritePalette(look), [look]);
  const a11y = label ? { role: 'img' as const, 'aria-label': label } : { 'aria-hidden': true as const };

  if (variant === 'scene') {
    const rects = toRects(rows, palette, 16, GROUND - SPRITE_H);
    return (
      <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} className={className} shapeRendering="crispEdges" {...a11y}>
        {SCENE.map((r, i) => (
          <rect key={`s${i}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} opacity={r.opacity} />
        ))}
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </svg>
    );
  }

  if (variant === 'bust') {
    const rects = toRects(rows.slice(0, 14), palette);
    return (
      <svg viewBox="0 -2 16 16" className={className} shapeRendering="crispEdges" {...a11y}>
        <rect x="0" y="-2" width="16" height="16" fill="#2C2444" />
        <rect x="0" y="11" width="16" height="3" fill="#3A2A4B" />
        {rects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
        ))}
      </svg>
    );
  }

  const rects = toRects(rows, palette);
  return (
    <svg viewBox="0 0 16 19" className={className} shapeRendering="crispEdges" {...a11y}>
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
});
