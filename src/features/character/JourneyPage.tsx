import { Lock } from 'lucide-react';
import { useEffect, useMemo, useRef } from 'react';
import { Page } from '../../components/layout/AppShell';
import { ProgressBar } from '../../components/ui/controls';
import { journeyState, LANDMARKS, type Landmark } from '../../domain/journey';
import { landmarkRects, LANDMARK_ART_H, LANDMARK_ART_W } from '../../game/landmarks';
import { Mascot } from '../../game/Mascot';
import { PixelAvatar } from '../../game/PixelAvatar';
import { useCharacterLook, useTotals } from '../../store/hooks';
import { useData } from '../../store/store';
import { CharacterTabs } from './CharacterTabs';

/* Mapa vertical: começa embaixo (Acampamento) e sobe em zigue-zague. */
const W = 320;
const GAP = 150;
const PAD_TOP = 70;
const PAD_BOTTOM = 70;
const N = LANDMARKS.length;
const H = PAD_TOP + (N - 1) * GAP + PAD_BOTTOM;
const ICON = 64;

type Pt = [number, number];

const pointOf = (i: number): Pt => [i % 2 === 0 ? 78 : W - 78, H - PAD_BOTTOM - i * GAP];

/** Curva entre o marco i e o i+1, saindo e chegando na vertical. */
function segment(i: number): [Pt, Pt, Pt, Pt] {
  const a = pointOf(i);
  const b = pointOf(i + 1);
  return [a, [a[0], a[1] - GAP * 0.55], [b[0], b[1] + GAP * 0.55], b];
}

function bezier([p0, p1, p2, p3]: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t;
  const f = (k: 0 | 1) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k];
  return [f(0), f(1)];
}

/** Primeira parte da curva, até t (de Casteljau). */
function splitAt([p0, p1, p2, p3]: [Pt, Pt, Pt, Pt], t: number): [Pt, Pt, Pt, Pt] {
  const lerp = (a: Pt, b: Pt): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const q0 = lerp(p0, p1);
  const q1 = lerp(p1, p2);
  const q2 = lerp(p2, p3);
  const r0 = lerp(q0, q1);
  const r1 = lerp(q1, q2);
  return [p0, q0, r0, lerp(r0, r1)];
}

const d = (s: [Pt, Pt, Pt, Pt]) => `M${s[0].join(' ')} C${s[1].join(' ')} ${s[2].join(' ')} ${s[3].join(' ')}`;

const FULL_PATH = Array.from({ length: N - 1 }, (_, i) => d(segment(i))).join(' ');

/** Estrelas fixas no céu do mapa. */
const STARS: Pt[] = (() => {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 46 }, () => [Math.round(rnd() * W), Math.round(rnd() * (H - 40))] as Pt);
})();

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function LandmarkIcon({ landmark, reached, at }: { landmark: Landmark; reached: boolean; at: Pt }) {
  const scale = ICON / LANDMARK_ART_W;
  const h = LANDMARK_ART_H * scale;
  return (
    <g>
      <ellipse
        cx={at[0]}
        cy={at[1] + 4}
        rx={ICON / 2 + 8}
        ry={h / 2 + 12}
        fill="var(--color-pedra-2)"
        stroke={reached ? 'var(--color-ouro)' : 'var(--color-linha-forte)'}
        strokeWidth={2}
      />
      <g
        transform={`translate(${at[0] - ICON / 2} ${at[1] - h / 2 + 4}) scale(${scale})`}
        shapeRendering="crispEdges"
        opacity={reached ? 1 : 0.35}
      >
        {landmarkRects(landmark.art).map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} fill={r.fill} />
        ))}
      </g>
    </g>
  );
}

export function JourneyPage() {
  const totals = useTotals();
  const look = useCharacterLook();
  const name = useData((d) => d.character.name);
  const state = journeyState(totals.level, totals.progress.pct);
  const youRef = useRef<HTMLDivElement>(null);

  const reachedIdx = Math.floor(state.position);
  const frac = state.position - reachedIdx;
  const { trail, you } = useMemo(() => {
    const parts = Array.from({ length: reachedIdx }, (_, i) => d(segment(i)));
    if (reachedIdx >= N - 1) {
      const p = pointOf(N - 1);
      return { trail: parts.join(' '), you: [p[0] - ICON / 2 - 26, p[1] - 6] as Pt };
    }
    // O personagem fica sempre entre dois marcos, sem cobrir nenhum deles.
    const t = 0.22 + frac * 0.6;
    const seg = segment(reachedIdx);
    parts.push(d(splitAt(seg, t)));
    return { trail: parts.join(' '), you: bezier(seg, t) };
  }, [reachedIdx, frac]);

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
    youRef.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  }, []);

  const next = state.next;
  const toNext = next ? (totals.level - state.current.level + totals.progress.pct) / (next.level - state.current.level) : 1;

  return (
    <Page title="Jornada" subtitle={name}>
      <CharacterTabs />
      <div className="mx-auto grid w-full max-w-[440px] gap-4 pb-6">
        <section className="card grid gap-2 p-4" aria-label="Onde você está">
          <p className="eyebrow">Nível {totals.level}</p>
          <p className="text-[17px] font-semibold">
            {next ? (
              <>
                Entre {state.current.name} e {next.name}
              </>
            ) : (
              <>Você chegou ao {state.current.name}</>
            )}
          </p>
          {next ? (
            <>
              <ProgressBar
                value={toNext}
                className="h-2"
                color="linear-gradient(90deg, var(--color-ouro), var(--color-poente))"
                label={`Caminho até ${next.name}`}
              />
              <p className="text-[13px] text-texto-2">
                {state.levelsToNext === 1 ? 'Falta 1 nível' : `Faltam ${state.levelsToNext} níveis`} para chegar ao {next.name} (nível{' '}
                {next.level}).
              </p>
            </>
          ) : (
            <p className="text-[13px] text-texto-2">O mapa acabou, mas a jornada continua: cada nível segue rendendo Âmbar.</p>
          )}
        </section>

        <section className="card relative overflow-hidden" aria-label="Mapa da jornada">
          <div className="relative" style={{ aspectRatio: `${W} / ${H}` }}>
            <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" aria-hidden="true">
              <defs>
                <linearGradient id="jornada-ceu" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#10131c" />
                  <stop offset="0.7" stopColor="#171b27" />
                  <stop offset="1" stopColor="#221f24" />
                </linearGradient>
              </defs>
              <rect width={W} height={H} fill="url(#jornada-ceu)" />
              {STARS.map(([x, y], i) => (
                <rect key={i} x={x} y={y} width={i % 5 === 0 ? 2 : 1.4} height={i % 5 === 0 ? 2 : 1.4} fill="#f3ebdd" opacity={0.25 + (i % 4) * 0.1} />
              ))}
              <path d={FULL_PATH} fill="none" stroke="var(--color-linha-forte)" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 11" />
              <path d={trail} fill="none" stroke="var(--color-ouro)" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 11" />
              {LANDMARKS.map((l, i) => (
                <LandmarkIcon key={l.art} landmark={l} reached={i <= reachedIdx} at={pointOf(i)} />
              ))}
            </svg>

            <ol className="absolute inset-0 m-0 list-none p-0">
              {LANDMARKS.map((l, i) => {
                const [x, y] = pointOf(i);
                const reached = i <= reachedIdx;
                const left = x < W / 2;
                return (
                  <li
                    key={l.art}
                    className={`absolute grid w-[52%] -translate-y-1/2 gap-0.5 ${left ? 'text-left' : 'text-right'}`}
                    style={left ? { left: pct(x + ICON / 2 + 16, W), top: pct(y, H) } : { right: pct(W - x + ICON / 2 + 16, W), top: pct(y, H) }}
                  >
                    <p className={`text-[14px] leading-tight font-semibold ${reached ? 'text-texto' : 'text-texto-3'}`}>{l.name}</p>
                    {reached ? (
                      <p className="text-[12px] leading-snug text-texto-2">{l.text}</p>
                    ) : (
                      <p className={`flex items-center gap-1 text-[12px] text-texto-3 ${left ? '' : 'justify-end'}`}>
                        <Lock size={11} aria-hidden="true" /> Nível {l.level}
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>

            <div
              ref={youRef}
              className="absolute -translate-x-1/2 -translate-y-[85%]"
              style={{ left: pct(you[0], W), top: pct(you[1], H) }}
            >
              <div className="relative grid justify-items-center">
                <Mascot mood="feliz" className="absolute bottom-5 left-full ml-0.5 size-9" />
                <PixelAvatar look={look} variant="bust" className="size-11 rounded-xl border-2 border-ouro" label={`${name}, nível ${totals.level}`} />
                <span className="mt-0.5 rounded-full bg-ouro px-1.5 font-game text-[11px] leading-[16px] text-tinta">Você</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </Page>
  );
}
