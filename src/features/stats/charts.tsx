import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/*
 * Gráficos em SVG feitos à mão: colunas finas com ponta arredondada, linha de
 * 2 px com área bem leve, grade em linhas finas e dica ao passar o dedo ou o
 * mouse (também pelo teclado). As cores do texto nunca são as da série.
 */

export function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/** Marcas "redondas" para o eixo: 0, 25, 50… até passar do máximo. */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = 0; v < max + step * 0.999; v += step) ticks.push(Math.round(v * 100) / 100);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

const nfCompact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
const nf = new Intl.NumberFormat('pt-BR');

export function axisNumber(v: number, top: number): string {
  return top >= 10_000 ? nfCompact.format(v) : nf.format(v);
}

/** Caixinha da dica, posicionada dentro do gráfico. */
function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const w = 168;
  const left = Math.min(Math.max(x - w / 2, 0), Math.max(0, width - w));
  return (
    <div
      className="pointer-events-none absolute z-10 rounded-xl border border-linha-forte bg-pedra-3 px-3 py-2 text-[12.5px] shadow-[0_10px_24px_-8px_rgb(0_0_0/0.6)]"
      style={{ left, top: Math.max(0, y - 8), width: w, transform: 'translateY(-100%)' }}
      role="presentation"
    >
      {children}
    </div>
  );
}

export interface ColumnDatum {
  key: string;
  value: number;
  /** Rótulo do eixo X (vazio para pular). */
  label: string;
  /** Texto para leitor de tela e para a dica. */
  title: string;
  tooltip: ReactNode;
  /** Sem barra (ex.: dia que ainda não chegou). */
  empty?: boolean;
  highlight?: boolean;
}

const PAD_LEFT = 34;
const PAD_TOP = 18;
const AXIS_H = 22;

/** Colunas: uma série, base única, ponta arredondada. */
export function ColumnChart({ data, color, height = 180, unit }: { data: ColumnDatum[]; color: string; height?: number; unit: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, width - PAD_LEFT);
  const plotH = height - PAD_TOP - AXIS_H;
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.max(3, Math.min(24, band * 0.62));
  const y = (v: number) => PAD_TOP + plotH - (v / top) * plotH;
  const maxIdx = max > 0 ? data.findIndex((d) => d.value === max) : -1;

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} className="block overflow-visible" role="group" aria-label={`Gráfico de colunas, em ${unit}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD_LEFT} x2={width} y1={y(t)} y2={y(t)} stroke="var(--color-linha)" strokeWidth={1} shapeRendering="crispEdges" />
              <text x={PAD_LEFT - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-texto-3 text-[11px] tabular-nums">
                {axisNumber(t, top)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx = PAD_LEFT + band * i + band / 2;
            const h = d.empty ? 0 : Math.max(d.value > 0 ? 2 : 0, (d.value / top) * plotH);
            const x0 = cx - barW / 2;
            const base = PAD_TOP + plotH;
            const r = Math.min(4, barW / 2, h);
            const path =
              h > 0
                ? `M${x0},${base} V${base - h + r} Q${x0},${base - h} ${x0 + r},${base - h} H${x0 + barW - r} Q${x0 + barW},${base - h} ${x0 + barW},${base - h + r} V${base} Z`
                : '';
            const on = active === i;
            return (
              <g key={d.key}>
                {path && <path d={path} fill={color} opacity={active === null || on ? 1 : 0.55} />}
                {d.label && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    className={`text-[11px] ${d.highlight ? 'fill-texto font-semibold' : 'fill-texto-3'}`}
                  >
                    {d.label}
                  </text>
                )}
                {i === maxIdx && !d.empty && (
                  <text x={cx} y={base - h - 6} textAnchor="middle" className="fill-texto-2 text-[11px] font-semibold tabular-nums">
                    {nf.format(d.value)}
                  </text>
                )}
                <rect
                  x={PAD_LEFT + band * i}
                  y={PAD_TOP}
                  width={band}
                  height={plotH + AXIS_H}
                  fill="transparent"
                  tabIndex={0}
                  role="img"
                  aria-label={d.title}
                  className="outline-none focus-visible:stroke-ouro"
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                />
              </g>
            );
          })}
          <line
            x1={PAD_LEFT}
            x2={width}
            y1={PAD_TOP + plotH}
            y2={PAD_TOP + plotH}
            stroke="var(--color-linha-forte)"
            strokeWidth={1}
            shapeRendering="crispEdges"
          />
        </svg>
      )}
      {active !== null && data[active] && (
        <Tooltip x={PAD_LEFT + band * active + band / 2} y={y(data[active].empty ? 0 : data[active].value)} width={width}>
          {data[active].tooltip}
        </Tooltip>
      )}
    </div>
  );
}

export interface LinePoint {
  key: string;
  value: number;
  label: string;
  title: string;
  tooltip: ReactNode;
}

/** Linha com área leve e ponto no fim; a dica segue o X mais perto. */
export function LineChart({
  data,
  color,
  height = 190,
  endLabel,
  endText,
}: {
  data: LinePoint[];
  color: string;
  height?: number;
  /** Frase para leitor de tela. */
  endLabel: string;
  /** Valor escrito ao lado do último ponto. */
  endText: string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const padRight = 12;
  const plotW = Math.max(0, width - PAD_LEFT - padRight);
  const plotH = height - PAD_TOP - AXIS_H;
  const x = (i: number) => PAD_LEFT + (data.length > 1 ? (plotW * i) / (data.length - 1) : plotW / 2);
  const y = (v: number) => PAD_TOP + plotH - (v / top) * plotH;
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(' ');
  const area = data.length ? `${line} L${x(data.length - 1)},${PAD_TOP + plotH} L${x(0)},${PAD_TOP + plotH} Z` : '';
  const last = data.length - 1;

  const pick = (clientX: number, el: SVGSVGElement) => {
    const left = el.getBoundingClientRect().left;
    const rel = clientX - left - PAD_LEFT;
    const i = Math.round((rel / Math.max(1, plotW)) * (data.length - 1));
    setActive(Math.max(0, Math.min(last, i)));
  };

  return (
    <div ref={ref} className="relative" onPointerLeave={() => setActive(null)}>
      {width > 0 && data.length > 0 && (
        <svg
          width={width}
          height={height}
          className="block touch-pan-y overflow-visible outline-none"
          role="img"
          aria-label={`Gráfico de linha. ${endLabel}`}
          tabIndex={0}
          onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
          onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
          onFocus={() => setActive(last)}
          onBlur={() => setActive(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setActive((a) => Math.max(0, (a ?? last) - 1));
            if (e.key === 'ArrowRight') setActive((a) => Math.min(last, (a ?? last) + 1));
          }}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD_LEFT} x2={width - padRight} y1={y(t)} y2={y(t)} stroke="var(--color-linha)" strokeWidth={1} shapeRendering="crispEdges" />
              <text x={PAD_LEFT - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-texto-3 text-[11px] tabular-nums">
                {axisNumber(t, top)}
              </text>
            </g>
          ))}
          {data.map((d, i) =>
            d.label ? (
              <text key={d.key} x={x(i)} y={height - 6} textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'} className="fill-texto-3 text-[11px]">
                {d.label}
              </text>
            ) : null,
          )}
          <path d={area} fill={color} opacity={0.1} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {active !== null && (
            <line x1={x(active)} x2={x(active)} y1={PAD_TOP} y2={PAD_TOP + plotH} stroke="var(--color-texto-3)" strokeWidth={1} shapeRendering="crispEdges" />
          )}
          {active !== null && active !== last && (
            <circle cx={x(active)} cy={y(data[active].value)} r={4} fill={color} stroke="var(--color-pedra)" strokeWidth={2} />
          )}
          <circle cx={x(last)} cy={y(data[last].value)} r={5} fill={color} stroke="var(--color-pedra)" strokeWidth={2} />
          <text x={x(last)} y={y(data[last].value) - 12} textAnchor="end" className="fill-texto text-[12px] font-semibold tabular-nums">
            {endText}
          </text>
        </svg>
      )}
      {active !== null && data[active] && (
        <Tooltip x={x(active)} y={y(data[active].value)} width={width}>
          {data[active].tooltip}
        </Tooltip>
      )}
    </div>
  );
}
