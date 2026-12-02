import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { TaskIcon } from '../../components/icons';
import { colorHex } from '../../domain/constants';
import { DAY_MIN, endMin, layoutColumns, MAX_START, templateSegments, visibleRange } from '../../domain/routine';
import type { RoutineBlock, Weekday } from '../../domain/types';
import { formatDuration, formatMinutes, WEEKDAY_LONG, WEEKDAY_SHORT } from '../../lib/dates';
import { cssVars } from '../../lib/style';

const HOUR_PX = 56;
const PX = HOUR_PX / 60;
const GUTTER = 46;
const LONG_PRESS_MS = 320;

type Drag =
  | { kind: 'create'; wd: Weekday; anchor: number; current: number }
  | { kind: 'move'; block: RoutineBlock; fromWd: Weekday; wd: Weekday; grab: number; start: number; movable: boolean }
  | { kind: 'resize'; block: RoutineBlock; wd: Weekday; end: number };

interface Gesture {
  pointerId: number;
  x0: number;
  y0: number;
  touch: boolean;
  active: boolean;
  timer: number | null;
  drag: Drag;
}

export interface WeekGridProps {
  blocks: RoutineBlock[];
  weekdays: Weekday[];
  todayWd: Weekday;
  /** Minutos desde a meia-noite de hoje (pode passar de 1440 de madrugada). */
  nowMin: number;
  startHour: number;
  endHour: number;
  snap: number;
  dayTotals: Record<Weekday, number>;
  onCreate: (wd: Weekday, startMin: number, durationMin: number) => void;
  onOpen: (block: RoutineBlock, wd: Weekday) => void;
  onMove: (block: RoutineBlock, fromWd: Weekday, toWd: Weekday, startMin: number) => void;
  onResize: (block: RoutineBlock, durationMin: number) => void;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function WeekGrid({
  blocks,
  weekdays,
  todayWd,
  nowMin,
  startHour,
  endHour,
  snap,
  dayTotals,
  onCreate,
  onOpen,
  onMove,
  onResize,
}: WeekGridProps) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const gridStart = startHour * 60;
  const gridEnd = endHour * 60;
  const height = (gridEnd - gridStart) * PX;
  const single = weekdays.length === 1;

  // Durante um arraste por toque, impede a página de rolar.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const onTouchMove = (ev: TouchEvent) => {
      if (gesture.current?.active) ev.preventDefault();
    };
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    return () => el.removeEventListener('touchmove', onTouchMove);
  }, []);

  const slotAt = (clientX: number, clientY: number) => {
    const rect = bodyRef.current!.getBoundingClientRect();
    const width = rect.width - GUTTER;
    const idx = clamp(Math.floor(((clientX - rect.left - GUTTER) / width) * weekdays.length), 0, weekdays.length - 1);
    return { wd: weekdays[idx], minute: gridStart + (clientY - rect.top) / PX };
  };
  const round = (m: number) => Math.round(m / snap) * snap;
  const floor = (m: number) => Math.floor(m / snap) * snap;

  const activate = () => {
    const g = gesture.current;
    if (!g || g.active) return;
    if (g.drag.kind === 'move' && !g.drag.movable) return;
    g.active = true;
    try {
      bodyRef.current?.setPointerCapture(g.pointerId);
    } catch {
      // ponteiro já liberado
    }
    if (g.touch) navigator.vibrate?.(8);
    setDrag(g.drag);
  };

  const reset = () => {
    const g = gesture.current;
    if (g?.timer) window.clearTimeout(g.timer);
    gesture.current = null;
    setDrag(null);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || gesture.current) return;
    const target = e.target as HTMLElement;
    const blockEl = target.closest<HTMLElement>('[data-block-id]');
    const { wd, minute } = slotAt(e.clientX, e.clientY);
    let d: Drag;
    if (blockEl) {
      const block = blocks.find((b) => b.id === blockEl.dataset.blockId);
      if (!block) return;
      const segWd = Number(blockEl.dataset.wd) as Weekday;
      const continued = blockEl.dataset.continued === '1';
      if (target.closest('[data-handle]')) d = { kind: 'resize', block, wd: segWd, end: endMin(block) };
      else d = { kind: 'move', block, fromWd: segWd, wd: segWd, grab: minute - block.startMin, start: block.startMin, movable: !continued };
    } else {
      const anchor = clamp(floor(minute), 0, MAX_START);
      d = { kind: 'create', wd, anchor, current: anchor };
    }
    const touch = e.pointerType === 'touch';
    gesture.current = { pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, touch, active: false, timer: null, drag: d };
    if (touch) {
      gesture.current.timer = window.setTimeout(activate, LONG_PRESS_MS);
    } else {
      e.preventDefault();
      if (d.kind !== 'move') activate();
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    if (!g.active) {
      const dist = Math.hypot(e.clientX - g.x0, e.clientY - g.y0);
      if (g.touch) {
        if (dist > 10) reset(); // está rolando a página
        return;
      }
      if (dist < 4) return;
      activate();
      if (!g.active) return;
    }
    const { wd, minute } = slotAt(e.clientX, e.clientY);
    const d = g.drag;
    let next: Drag;
    if (d.kind === 'create') next = { ...d, current: clamp(round(minute), 0, gridEnd) };
    else if (d.kind === 'move') next = { ...d, wd, start: clamp(round(minute - d.grab), 0, MAX_START) };
    else next = { ...d, end: clamp(round(minute), d.block.startMin + snap, d.block.startMin + DAY_MIN) };
    g.drag = next;
    setDrag(next);
    if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
    else if (e.clientY < 90) window.scrollBy(0, -14);
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || e.pointerId !== g.pointerId) return;
    if (g.timer) window.clearTimeout(g.timer);
    gesture.current = null;
    setDrag(null);
    const d = g.drag;
    if (!g.active) {
      if (d.kind === 'create') onCreate(d.wd, d.anchor, 60);
      else onOpen(d.block, d.kind === 'move' ? d.fromWd : d.wd);
      return;
    }
    if (d.kind === 'create') {
      const s = Math.min(d.anchor, d.current);
      const en = Math.max(d.anchor, d.current);
      if (en - s < snap) onCreate(d.wd, d.anchor, 60);
      else onCreate(d.wd, s, en - s);
    } else if (d.kind === 'move') {
      if (d.wd !== d.fromWd || d.start !== d.block.startMin) onMove(d.block, d.fromWd, d.wd, d.start);
    } else if (d.end - d.block.startMin !== d.block.durationMin) {
      onResize(d.block, d.end - d.block.startMin);
    }
  };

  const top = (m: number) => (clamp(m, gridStart, gridEnd) - gridStart) * PX;
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);
  // De madrugada (antes da virada do dia), a linha fica no fim da coluna de hoje se a grade chegar lá.
  const lineWd = nowMin >= DAY_MIN && nowMin > gridEnd ? (((todayWd % 7) + 1) as Weekday) : todayWd;
  const lineMin = lineWd === todayWd ? nowMin : nowMin - DAY_MIN;
  const showMidnight = gridStart < DAY_MIN && gridEnd > DAY_MIN;

  return (
    <div className="card overflow-hidden">
      {/* Cabeçalho dos dias */}
      <div
        className="sticky top-[env(safe-area-inset-top)] z-20 grid border-b border-linha bg-pedra"
        style={{ gridTemplateColumns: `${GUTTER}px repeat(${weekdays.length}, minmax(0, 1fr))` }}
      >
        <div />
        {weekdays.map((wd) => (
          <div key={wd} className="border-l border-linha px-1 py-2 text-center">
            <div className={`text-[13px] font-semibold ${wd === todayWd ? 'text-ouro' : 'text-texto'}`}>
              {single ? WEEKDAY_LONG[wd] : WEEKDAY_SHORT[wd]}
            </div>
            <div className="text-[11.5px] text-texto-3">{dayTotals[wd] ? formatDuration(dayTotals[wd]) : '—'}</div>
          </div>
        ))}
      </div>

      {/* Corpo da grade */}
      <div
        ref={bodyRef}
        className="relative grid touch-pan-y select-none [-webkit-touch-callout:none]"
        style={{ gridTemplateColumns: `${GUTTER}px repeat(${weekdays.length}, minmax(0, 1fr))`, height }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={reset}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div className="relative" aria-hidden="true">
          {hours.map((h) => (
            <span
              key={h}
              className={`absolute right-2 -translate-y-1/2 text-[11px] tabular-nums first:translate-y-0 ${h >= 24 ? 'text-ouro/80' : 'text-texto-3'}`}
              style={{ top: (h * 60 - gridStart) * PX + (h === startHour ? 2 : 0) }}
            >
              {formatMinutes(h * 60)}
            </span>
          ))}
        </div>

        {weekdays.map((wd) => {
          const segs = templateSegments(blocks, wd).flatMap((s) => {
            const r = visibleRange(s, gridStart, gridEnd);
            return r ? [{ ...s, ...r }] : [];
          });
          const placed = layoutColumns(segs);
          return (
            <div key={wd} className="grid-lines relative border-l border-linha" style={cssVars({ '--hour': `${HOUR_PX}px` })}>
              {wd === todayWd && <div className="pointer-events-none absolute inset-0 bg-ouro/[0.035]" />}
              {showMidnight && (
                <div
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-ouro/45"
                  style={{ top: top(DAY_MIN) }}
                  title="Meia-noite: daqui para baixo ainda conta como este dia"
                />
              )}
              {placed.map(({ item: seg, col, cols }) => {
                const b = seg.block;
                const hiddenByDrag = drag?.kind === 'move' && drag.block.id === b.id && drag.movable;
                const resizing = drag?.kind === 'resize' && drag.block.id === b.id && !seg.continued;
                const segEnd = resizing ? drag.end : seg.end;
                const y = top(seg.start);
                const h = Math.max(top(segEnd) - y, 20);
                const range = `${formatMinutes(b.startMin)}–${formatMinutes(resizing ? drag.end : endMin(b))}`;
                return (
                  <div
                    key={`${b.id}-${seg.continued ? 'c' : 's'}`}
                    data-block-id={b.id}
                    data-wd={wd}
                    data-continued={seg.continued ? '1' : '0'}
                    className={`group tint absolute overflow-hidden rounded-[9px] px-1.5 py-1 transition-opacity ${seg.continued ? 'border-dashed' : ''} ${
                      hiddenByDrag ? 'opacity-35' : ''
                    } ${drag ? '' : 'cursor-grab'}`}
                    style={cssVars(
                      { '--c': colorHex(b.color) },
                      { top: y, height: h, left: `calc(${(col / cols) * 100}% + 2px)`, width: `calc(${100 / cols}% - 4px)` },
                    )}
                  >
                    <button
                      type="button"
                      className="absolute inset-0 z-0"
                      aria-label={`${b.title}, ${range}${seg.continued ? ' (continuação)' : ''}`}
                      onClick={(e) => {
                        if (e.detail === 0) onOpen(b, wd);
                      }}
                    />
                    <div className="pointer-events-none relative flex items-center gap-1 text-[12px] leading-tight font-semibold">
                      <TaskIcon id={b.icon} size={12} className="shrink-0 text-[var(--c)]" />
                      <span className="truncate">{b.title}</span>
                    </div>
                    {h >= 36 && <div className="pointer-events-none relative truncate text-[11px] text-texto-2">{range}</div>}
                    {!seg.continued && endMin(b) <= gridEnd && (
                      <div data-handle className="absolute inset-x-0 bottom-0 z-10 h-2.5 cursor-ns-resize" aria-hidden="true">
                        <div className="mx-auto mt-1 h-[3px] w-6 rounded-full bg-[var(--c)] opacity-0 transition-opacity group-hover:opacity-60" />
                      </div>
                    )}
                  </div>
                );
              })}

              {drag?.kind === 'create' && drag.wd === wd && (
                <div
                  className="pointer-events-none absolute inset-x-1 rounded-[9px] border-2 border-dashed border-ouro bg-ouro/10 px-1.5 py-1 text-[11.5px] font-semibold text-ouro"
                  style={{
                    top: top(Math.min(drag.anchor, drag.current)),
                    height: Math.max(Math.abs(drag.current - drag.anchor), snap) * PX,
                  }}
                >
                  {formatMinutes(Math.min(drag.anchor, drag.current))}–
                  {formatMinutes(Math.max(drag.current, drag.anchor + (drag.current === drag.anchor ? snap : 0)))}
                </div>
              )}

              {drag?.kind === 'move' && drag.movable && drag.wd === wd && (
                <div
                  className="tint-strong pointer-events-none absolute inset-x-1 z-10 rounded-[9px] px-1.5 py-1 shadow-[0_10px_24px_-8px_rgb(0_0_0/0.7)]"
                  style={cssVars(
                    { '--c': colorHex(drag.block.color) },
                    { top: top(drag.start), height: Math.max(top(drag.start + drag.block.durationMin) - top(drag.start), 20) },
                  )}
                >
                  <div className="truncate text-[12px] font-semibold">{drag.block.title}</div>
                  <div className="text-[11px] text-texto-2">
                    {formatMinutes(drag.start)}–{formatMinutes(drag.start + drag.block.durationMin)}
                    {drag.block.days.length > 1 && drag.wd === drag.fromWd && ' · todos os dias'}
                  </div>
                </div>
              )}

              {wd === lineWd && lineMin >= gridStart && lineMin <= gridEnd && (
                <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-brasa" style={{ top: top(lineMin) }}>
                  <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-brasa" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
