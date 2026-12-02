import type { CharacterLook, HairStyle } from '../domain/types';

/*
 * Personagem em pixel art, 16 × 19. Cada letra é um pixel:
 * o contorno · h/H cabelo · s pele · r bochecha · m boca · e/w olho
 * c/C túnica · b/B lenço · k cinto · p calça · f bota · . transparente
 */
const HEADS: Record<HairStyle, string[]> = {
  curto: [
    '.....oooooo.....',
    '...oohhhhhhoo...',
    '..ohhhHHhhhhho..',
    '.ohhhHhhhhhhhho.',
    '.ohhhhhhhhhhhho.',
    '.ohhsssssssshho.',
  ],
  longo: [
    '.....oooooo.....',
    '...oohhhhhhoo...',
    '..ohhhHHhhhhho..',
    '.ohhhHhhhhhhhho.',
    '.ohhhhhhhhhhhho.',
    '.ohhsssssssshho.',
  ],
  turbante: [
    '.....oooooo.....',
    '...oobbbbbboo...',
    '..obbbBBbbbbbo..',
    '.obbbbbbbbbbbbo.',
    '.oBBBBBBBBBBBBo.',
    '.ohhsssssssshho.',
  ],
};

const FACE = ['.ohsswesswessho.', '.ohsseesseessho.', '.ohsrssssssrsho.'];

const CHIN: Record<HairStyle, string[]> = {
  curto: ['..ossssmmsssso..', '...oooossoooo...', '...ocbbbbbbco...'],
  longo: ['.ohssssmmssssho.', '.ohoooossooooho.', '.ohocbbbbbbcoho.'],
  turbante: ['..ossssmmsssso..', '...oooossoooo...', '...ocbbbbbbco...'],
};

const BODY = [
  '..occcccccccco..',
  '..osCccccccCso..',
  '...okkkkkkkko...',
  '...occcCCccco...',
  '....oppooppo....',
  '...offfoofffo...',
  '...oooooooooo...',
];

export const SPRITE_W = 16;
export const SPRITE_H = 19;

export function spriteRows(style: HairStyle): string[] {
  return [...HEADS[style], ...FACE, ...CHIN[style], ...BODY];
}

export const SKINS = [
  { s: '#F6D3B3', r: '#EFA593', m: '#9A4A3A' },
  { s: '#E3AD83', r: '#D88768', m: '#8A3E2E' },
  { s: '#B8784F', r: '#A35A3B', m: '#5E2B1C' },
  { s: '#7B4A2E', r: '#6A3722', m: '#3A1A10' },
];

export const HAIR_COLORS = [
  { name: 'Preto', h: '#2A2320', H: '#4A3D37' },
  { name: 'Castanho', h: '#6B4226', H: '#8E5C38' },
  { name: 'Ruivo', h: '#C2592B', H: '#DE7A45' },
  { name: 'Loiro', h: '#E5C065', H: '#F4DD98' },
  { name: 'Grisalho', h: '#C9C6D1', H: '#E8E6EE' },
  { name: 'Verde-oásis', h: '#2F9C8A', H: '#4FC2AE' },
];

export const TUNICS = [
  { name: 'Ouro', c: '#E9B85C', C: '#C2913E' },
  { name: 'Poente', c: '#E7833F', C: '#BF6428' },
  { name: 'Oásis', c: '#3BB9A1', C: '#2B8F7C' },
  { name: 'Céu', c: '#5E9BEA', C: '#4479C2' },
  { name: 'Crepúsculo', c: '#A685EC', C: '#8264C9' },
];

export const SCARVES = [
  { name: 'Terracota', b: '#D9693F', B: '#B04F2C' },
  { name: 'Areia clara', b: '#F1DDB0', B: '#CDB37E' },
  { name: 'Anil', b: '#7C83F0', B: '#5C62C9' },
  { name: 'Rosa do deserto', b: '#E8799F', B: '#C2587C' },
  { name: 'Oásis', b: '#3BB9A1', B: '#2B8F7C' },
];

export const HAIR_STYLES: { id: HairStyle; name: string }[] = [
  { id: 'curto', name: 'Curto' },
  { id: 'longo', name: 'Longo' },
  { id: 'turbante', name: 'Turbante' },
];

export function spritePalette(look: CharacterLook): Record<string, string> {
  const skin = SKINS[look.skin] ?? SKINS[0];
  const hair = HAIR_COLORS[look.hairColor] ?? HAIR_COLORS[0];
  const tunic = TUNICS[look.tunic] ?? TUNICS[0];
  const scarf = SCARVES[look.scarf] ?? SCARVES[0];
  return {
    o: '#1A1411',
    e: '#1A1411',
    w: '#FFF6E6',
    s: skin.s,
    r: skin.r,
    m: skin.m,
    h: hair.h,
    H: hair.H,
    c: tunic.c,
    C: tunic.C,
    b: scarf.b,
    B: scarf.B,
    k: '#5B3A24',
    p: '#343A52',
    f: '#6A4329',
  };
}

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

/** Converte as linhas em retângulos (junta pixels vizinhos da mesma cor). */
export function toRects(rows: string[], palette: Record<string, string>, dx = 0, dy = 0): PixelRect[] {
  const out: PixelRect[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x];
      let n = 1;
      while (row[x + n] === ch) n++;
      const fill = palette[ch];
      if (ch !== '.' && fill) out.push({ x: x + dx, y: y + dy, w: n, fill });
      x += n;
    }
  });
  return out;
}

/* Cenários: céu em faixas, lua ou sol, estrelas e duas dunas. */
export const SCENE_W = 48;
export const SCENE_H = 36;
export const GROUND = 26;

const back = (x: number) => Math.round(23 + 2.6 * Math.sin(x / 6.5 + 0.4) + 1.4 * Math.sin(x / 2.9 + 1.7));
const front = (x: number) => (x >= 17 && x <= 30 ? GROUND : Math.round(28.5 + 2.4 * Math.sin(x / 8 + 1.71)));

/** Altura do chão (topo da duna da frente) em cada coluna. */
export const groundAt = front;

export interface SceneRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  opacity?: number;
}

interface Disc {
  cx: number;
  cy: number;
  /** Raio ao quadrado. */
  r2: number;
  fill: string;
  /** Lua minguante: tira um disco deslocado. */
  bite?: { dx: number; dy: number };
}

export interface SceneTheme {
  sky: [number, string][];
  stars: [number, number, number?][];
  discs: Disc[];
  back: [string, string];
  front: [string, string];
  /** Fundo do retrato (busto): céu e faixa de baixo. */
  bust: [string, string];
  /** Desenhos entre a duna de trás e a da frente. */
  behind?: (r: SceneRect[]) => void;
  /** Desenhos na frente de tudo (menos o personagem). */
  extras?: (r: SceneRect[]) => void;
}

const STARS: [number, number][] = [
  [4, 3],
  [11, 8],
  [27, 2],
  [44, 13],
  [19, 5],
  [31, 9],
  [8, 15],
];

function oasisExtras(r: SceneRect[]): void {
  // Lago na duna da frente, à esquerda.
  for (let y = 30; y <= 33; y++) {
    for (let x = 1; x <= 15; x++) {
      const a = (x - 8) / 7;
      const b = (y - 31.5) / 2;
      if (a * a + b * b > 1) continue;
      const fill = y === 30 ? '#1F6E60' : y === 31 && x > 3 && x < 10 ? '#7FD8C6' : '#2B8F7C';
      r.push({ x, y, w: 1, h: 1, fill });
    }
  }
}

const PALM_CROWN = [
  '...gg.gg...',
  '.ggGGgGGgg.',
  'gGGgGtGgGGg',
  'g..g.t.g..g',
  '..g..t..g..',
];

/** Palmeira: tronco em gomos e copa de folhas. `top` é a linha de cima da copa. */
function palm(r: SceneRect[], x: number, top: number, bottom: number, lean: -1 | 1): void {
  const trunkTop = top + 2;
  for (let y = trunkTop; y <= bottom; y++) {
    const dx = y < trunkTop + (bottom - trunkTop) / 2 ? 0 : -lean;
    r.push({ x: x + dx, y, w: 1, h: 1, fill: (y - trunkTop) % 3 === 2 ? '#5E3E25' : '#7A5232' });
  }
  const colors: Record<string, string> = { g: '#3E9B5A', G: '#2B7442', t: '#7A5232' };
  PALM_CROWN.forEach((row, dy) => {
    for (let i = 0; i < row.length; i++) {
      const fill = colors[row[i]];
      if (fill) r.push({ x: x - 5 + i, y: top + dy, w: 1, h: 1, fill });
    }
  });
}

export const SCENE_THEMES: Record<string, SceneTheme> = {
  crepusculo: {
    sky: [
      [0, '#1A1830'],
      [6, '#221E3A'],
      [11, '#2C2444'],
      [15, '#3A2A4B'],
      [19, '#4E3150'],
      [23, '#663A51'],
    ],
    stars: STARS,
    discs: [{ cx: 38.5, cy: 7.5, r2: 12.6, fill: '#F3E3C0' }],
    back: ['#9A5134', '#BC6A44'],
    front: ['#D19A49', '#F0C46A'],
    bust: ['#2C2444', '#3A2A4B'],
  },
  'noite-estrelada': {
    sky: [
      [0, '#080B1A'],
      [6, '#0C1024'],
      [11, '#11162E'],
      [15, '#161C38'],
      [19, '#1C2242'],
      [23, '#252A4C'],
    ],
    stars: [
      ...STARS,
      [2, 9, 0.5],
      [14, 2, 0.9],
      [16, 11, 0.5],
      [23, 7, 0.6],
      [24, 14, 0.4],
      [29, 5, 0.9],
      [36, 15, 0.5],
      [41, 2, 0.6],
      [46, 6, 0.8],
      [6, 6, 0.9],
      [33, 12, 0.4],
      [12, 12, 0.6],
      [20, 1, 0.5],
      [1, 1, 0.7],
    ],
    discs: [{ cx: 38.5, cy: 7.5, r2: 10.6, fill: '#F3EBDD', bite: { dx: 2, dy: -1 } }],
    back: ['#4B3B5C', '#5E4A70'],
    front: ['#8C6F62', '#A9876F'],
    bust: ['#11162E', '#1C2242'],
  },
  amanhecer: {
    sky: [
      [0, '#2E3A6E'],
      [6, '#4B4F86'],
      [11, '#7A5F92'],
      [15, '#B06E8A'],
      [19, '#E08A78'],
      [23, '#F3AE6E'],
    ],
    stars: [
      [4, 3, 0.4],
      [27, 2, 0.3],
      [44, 4, 0.4],
    ],
    discs: [
      { cx: 11.5, cy: 21.5, r2: 30, fill: '#FFD08A' },
      { cx: 11.5, cy: 21.5, r2: 18, fill: '#FFE7B5' },
    ],
    back: ['#B5683F', '#D9844F'],
    front: ['#E2AE5C', '#F8D68C'],
    bust: ['#7A5F92', '#B06E8A'],
  },
  oasis: {
    sky: [
      [0, '#24507E'],
      [6, '#2F6293'],
      [11, '#3E75A4'],
      [15, '#5389B2'],
      [19, '#6E9DBD'],
      [23, '#94B6C8'],
    ],
    stars: [],
    discs: [{ cx: 40.5, cy: 6.5, r2: 7, fill: '#FFF1C8' }],
    back: ['#B9774A', '#D69361'],
    front: ['#DDB063', '#F4D28A'],
    bust: ['#3E75A4', '#5389B2'],
    behind: (r) => {
      palm(r, 6, 13, 27, 1);
      palm(r, 42, 12, 24, -1);
    },
    extras: oasisExtras,
  },
};

export function sceneTheme(id: string | null | undefined): SceneTheme {
  return (id && SCENE_THEMES[id]) || SCENE_THEMES.crepusculo;
}

function buildScene(theme: SceneTheme): SceneRect[] {
  const r: SceneRect[] = [];
  theme.sky.forEach(([y, fill], i) => {
    const y2 = i + 1 < theme.sky.length ? theme.sky[i + 1][0] : SCENE_H;
    r.push({ x: 0, y, w: SCENE_W, h: y2 - y, fill });
  });
  for (const [x, y, o] of theme.stars) r.push({ x, y, w: 1, h: 1, fill: '#F3EBDD', opacity: o ?? 0.7 });
  for (const d of theme.discs) {
    const rad = Math.ceil(Math.sqrt(d.r2));
    for (let y = Math.floor(d.cy - rad); y <= Math.ceil(d.cy + rad); y++) {
      for (let x = Math.floor(d.cx - rad); x <= Math.ceil(d.cx + rad); x++) {
        const a = x - d.cx;
        const b = y - d.cy;
        if (a * a + b * b > d.r2) continue;
        if (d.bite) {
          const c = x - d.cx - d.bite.dx;
          const e = y - d.cy - d.bite.dy;
          if (c * c + e * e <= d.r2) continue;
        }
        r.push({ x, y, w: 1, h: 1, fill: d.fill });
      }
    }
  }
  for (let x = 0; x < SCENE_W; x++) {
    const t = back(x);
    r.push({ x, y: t, w: 1, h: SCENE_H - t, fill: theme.back[0] }, { x, y: t, w: 1, h: 1, fill: theme.back[1] });
  }
  theme.behind?.(r);
  for (let x = 0; x < SCENE_W; x++) {
    const t = front(x);
    r.push({ x, y: t, w: 1, h: SCENE_H - t, fill: theme.front[0] }, { x, y: t, w: 1, h: 1, fill: theme.front[1] });
  }
  theme.extras?.(r);
  for (let x = 18; x <= 29; x++) r.push({ x, y: GROUND, w: 1, h: 1, fill: '#000000', opacity: 0.22 });
  return r;
}

const SCENE_CACHE = new Map<string, SceneRect[]>();

/** Retângulos do cenário (calculados uma vez por tema). */
export function sceneRects(id: string | null | undefined): SceneRect[] {
  const key = id && SCENE_THEMES[id] ? id : 'crepusculo';
  let rects = SCENE_CACHE.get(key);
  if (!rects) {
    rects = buildScene(SCENE_THEMES[key]);
    SCENE_CACHE.set(key, rects);
  }
  return rects;
}
