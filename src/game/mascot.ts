import type { MascotMood } from '../domain/mascot';
import { toRects, type SceneRect } from './sprites';

/* Tâmara, o feneco: 26 × 25 pixels. Cada humor troca olhos e boca e pode pôr um detalhe. */

export const MASCOT_W = 26;
export const MASCOT_H = 25;

const BASE = [
  '..oo..................oo..',
  '.oeeo................oeeo.',
  '.oeeeo..............oeeeo.',
  '.oeeefo............ofeeeo.',
  '.ofeeefo..........ofeeefo.',
  '..ofeeefoooooooooofeeefo..',
  '..offeefffffffffffffeffo..',
  '..offffffffffffffffffffo..',
  '.offffffffffffffffffffffo.',
  '.offffffffffffffffffffffo.',
  '.offffffffffffffffffffffo.',
  '.offrrfffwwwwwwwwfffrrffo.',
  '..offffwwwwwnnwwwwwffffo..',
  '..offfwwwwwwwwwwwwwwfffo..',
  '...offfwwwwwwwwwwwwfffo...',
  '....ooffffffffffffffoo....',
  '.....ossSssssssSsssso.....',
  '....osssSssssssSssssso....',
  '....offwwwwwwwwwwwwffo..oo',
  '....offwwwwwwwwwwwwffo.oto',
  '....offfwwwwwwwwwwfffoofto',
  '....offfffwwwwwwfffffoffo.',
  '....offfffffffffffffffffo.',
  '....ofo.offo....offo.ofo..',
  '....oo..oooo....oooo..oo..',
];

const PALETTE: Record<string, string> = {
  o: '#2a1e1a',
  k: '#2a1e1a',
  e: '#e9a08f',
  f: '#e8c48a',
  w: '#fff1dc',
  t: '#fff1dc',
  n: '#3a2520',
  M: '#3a2520',
  r: '#e88a7a',
  s: '#3bb9a1',
  S: '#2a8c79',
  h: '#ffffff',
  m: '#e06b6b',
  z: '#a685ec',
  y: '#e9b85c',
  b: '#5e9bea',
};

/** [linha, coluna, pixels]; espaço mantém o que já estava. */
type Patch = [number, number, string];

const STAR = (y: number, x: number): Patch[] => [
  [y, x + 1, 'y'],
  [y + 1, x, 'yyy'],
  [y + 2, x + 1, 'y'],
];

const OPEN_EYES: Patch[] = [
  [9, 5, 'kh'],
  [10, 5, 'kk'],
  [9, 19, 'kh'],
  [10, 19, 'kk'],
];

const MOODS: Record<MascotMood, Patch[]> = {
  feliz: [...OPEN_EYES, [13, 11, 'M  M'], [14, 12, 'MM']],
  festa: [
    [9, 5, 'kk'],
    [10, 4, 'k  k'],
    [9, 19, 'kk'],
    [10, 18, 'k  k'],
    [13, 11, 'MMMM'],
    [14, 12, 'mm'],
    ...STAR(0, 8),
    ...STAR(2, 15),
    [0, 15, 'y'],
  ],
  sono: [
    [10, 4, 'kkk'],
    [10, 19, 'kkk'],
    [13, 12, 'MM'],
    [0, 13, 'zzzz'],
    [1, 15, 'z'],
    [2, 14, 'z'],
    [3, 13, 'zzzz'],
    [3, 10, 'z'],
  ],
  foco: [
    [8, 4, 'oo'],
    [8, 20, 'oo'],
    [9, 5, 'kk'],
    [10, 5, 'kh'],
    [9, 19, 'kk'],
    [10, 19, 'kh'],
    [13, 12, 'MM'],
  ],
  preocupado: [
    [7, 7, 'o'],
    [8, 6, 'o'],
    [7, 18, 'o'],
    [8, 19, 'o'],
    ...OPEN_EYES,
    [13, 12, 'MM'],
    [14, 11, 'M  M'],
    [7, 22, 'b'],
    [8, 21, 'bbb'],
  ],
};

function apply(rows: string[], patches: Patch[]): string[] {
  const out = rows.map((r) => r.split(''));
  for (const [y, x, s] of patches) {
    for (let i = 0; i < s.length; i++) if (s[i] !== ' ' && out[y]?.[x + i] !== undefined) out[y][x + i] = s[i];
  }
  return out.map((r) => r.join(''));
}

const cache = new Map<MascotMood, SceneRect[]>();

/** Retângulos de pixel do feneco no humor pedido. */
export function mascotRects(mood: MascotMood): SceneRect[] {
  let rects = cache.get(mood);
  if (!rects) {
    rects = toRects(apply(BASE, MOODS[mood]), PALETTE).map((r) => ({ x: r.x, y: r.y, w: r.w, h: 1, fill: r.fill }));
    cache.set(mood, rects);
  }
  return rects;
}
