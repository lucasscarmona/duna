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

/* Cenário: crepúsculo em faixas, lua, estrelas e duas dunas. */
export const SCENE_W = 48;
export const SCENE_H = 36;
export const GROUND = 26;

const SKY: [number, string][] = [
  [0, '#1A1830'],
  [6, '#221E3A'],
  [11, '#2C2444'],
  [15, '#3A2A4B'],
  [19, '#4E3150'],
  [23, '#663A51'],
];

const back = (x: number) => Math.round(23 + 2.6 * Math.sin(x / 6.5 + 0.4) + 1.4 * Math.sin(x / 2.9 + 1.7));
const front = (x: number) => (x >= 17 && x <= 30 ? GROUND : Math.round(28.5 + 2.4 * Math.sin(x / 8 + 1.71)));

export interface SceneRect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
  opacity?: number;
}

function buildScene(): SceneRect[] {
  const r: SceneRect[] = [];
  SKY.forEach(([y, fill], i) => {
    const y2 = i + 1 < SKY.length ? SKY[i + 1][0] : SCENE_H;
    r.push({ x: 0, y, w: SCENE_W, h: y2 - y, fill });
  });
  for (const [x, y] of [
    [4, 3],
    [11, 8],
    [27, 2],
    [44, 13],
    [19, 5],
    [31, 9],
    [8, 15],
  ]) {
    r.push({ x, y, w: 1, h: 1, fill: '#F3EBDD', opacity: 0.7 });
  }
  for (let y = 2; y <= 13; y++) {
    for (let x = 33; x <= 44; x++) {
      const a = x - 38.5;
      const b = y - 7.5;
      if (a * a + b * b <= 12.6) r.push({ x, y, w: 1, h: 1, fill: '#F3E3C0' });
    }
  }
  for (let x = 0; x < SCENE_W; x++) {
    const t = back(x);
    r.push({ x, y: t, w: 1, h: SCENE_H - t, fill: '#9A5134' }, { x, y: t, w: 1, h: 1, fill: '#BC6A44' });
  }
  for (let x = 0; x < SCENE_W; x++) {
    const t = front(x);
    r.push({ x, y: t, w: 1, h: SCENE_H - t, fill: '#D19A49' }, { x, y: t, w: 1, h: 1, fill: '#F0C46A' });
  }
  for (let x = 18; x <= 29; x++) r.push({ x, y: GROUND, w: 1, h: 1, fill: '#000000', opacity: 0.22 });
  return r;
}

export const SCENE: SceneRect[] = buildScene();
