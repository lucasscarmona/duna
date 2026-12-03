import type { LandmarkArt } from '../domain/journey';
import { toRects, type SceneRect } from './sprites';

/* Marcos do mapa da jornada, em pixel art pequena (até 16 × 10). */

const PALETTE: Record<string, string> = {
  o: '#2a1e1a',
  a: '#e8c48a',
  d: '#c99a5b',
  r: '#c8643b',
  R: '#9a4a2c',
  g: '#5fae5a',
  G: '#3d7f45',
  t: '#8a5a3a',
  w: '#4f8fd0',
  W: '#a8d0f0',
  s: '#a39a8c',
  S: '#6f685e',
  f: '#e7833f',
  y: '#f2c76e',
  c: '#f3ebdd',
  C: '#b3aa9c',
  p: '#a685ec',
  P: '#cdb8ff',
  k: '#ffffff',
  m: '#e9b85c',
  M: '#c8862f',
};

const ART: Record<LandmarkArt, string[]> = {
  acampamento: [
    '.....o..........',
    '....oco.........',
    '...occCo.....f..',
    '..occcCCo...fyf.',
    '.occcoCCCo..fyf.',
    'occcoooCCCo.fyyf',
    'occcoooCCCo.tttt',
    'dddddddddddddddd',
  ],
  poco: [
    '..RRRRRRRRRR..',
    '.RRRRRRRRRRRR.',
    '..t....o...t..',
    '..t....o...t..',
    '..t...ooo..t..',
    '.sSsSsSsSsSsS.',
    '.SsSsSsSsSsSs.',
    '.sSsSsSsSsSsS.',
    'dddddddddddddd',
  ],
  canion: [
    'RR..........rR',
    'rRr........rrR',
    'rrRr......rRrr',
    'rrrRr....rrRrr',
    'Rrrrr....rrrrR',
    'rRrrrr..rrrrRr',
    'rrRrrr..rrRrrr',
    'rrrrRrddrrrrRr',
    'dddddddddddddd',
  ],
  oasis: [
    '..gg.gg.......',
    '.gGggGgg......',
    'gG.gtg.Gg.....',
    'g...t...g.....',
    '....t.........',
    '.....t........',
    '.....t........',
    '..wwwwwwwwww..',
    '.wWwwwwWwwwww.',
    'dddwwwwwwwwddd',
  ],
  ruinas: [
    'sssssss.......',
    'SSSSSSS.......',
    '.ss..ss....s..',
    '.sS..sS...sS..',
    '.sS..sS...sS..',
    '.sS..sS...sS..',
    '.sS..sS..ssss.',
    'sSSs.sSs.SsSs.',
    'dddddddddddddd',
  ],
  cidade: [
    '......y.......',
    '.....ccc......',
    '....cccCC.....',
    '....ccCCC.....',
    '.aa.ccCCC.aaa.',
    '.aa.cccCC.aaa.',
    'aaaaacoCCaaaaa',
    'aoaaacoCCaoaoa',
    'dddddddddddddd',
  ],
  dunas: [
    '........p.....',
    '........pp....',
    '..p.....p.....',
    '..pp...pp.....',
    '.pp...........',
    '..........aa..',
    '...aaa...aaaaa',
    '.aaaaaaaaaaddd',
    'aaaaaddaaadddd',
  ],
  'grande-oasis': [
    '.gg.gg....gg.gg.',
    'gGgGgGg..gGgGgGg',
    '...t........t...',
    '...t........t...',
    '....t......t....',
    '.wwwwwwwwwwwwww.',
    'wWwwwwWwwwwwWwww',
    'wwwwWwwwwwWwwwww',
    '.wwwwwwwwwwwwww.',
  ],
  observatorio: [
    'k.......k....k',
    '.........ooo..',
    '....sss.oo....',
    '...sSSSoo.....',
    '..sSSSSSs.....',
    '..sSSSSSs.....',
    '.ssssssss.....',
    '.sSsoosSs.....',
    'dddddddddddddd',
  ],
  coracao: [
    'y............y',
    '...mm..mm.....',
    '..mymmmmmM..y.',
    '..mmmmmmmM....',
    '...mmmmmM.....',
    '....mmmM......',
    '.....mM.......',
    '..aa......aa..',
    'aaaadaaaaadaaa',
  ],
};

export const LANDMARK_ART_W = 16;
export const LANDMARK_ART_H = 10;

/** Retângulos do marco, centralizados numa caixa de 16 × 10. */
export function landmarkRects(art: LandmarkArt): SceneRect[] {
  const rows = ART[art];
  const w = Math.max(...rows.map((r) => r.length));
  const dx = Math.floor((LANDMARK_ART_W - w) / 2);
  const dy = LANDMARK_ART_H - rows.length;
  return toRects(rows, PALETTE, dx, dy).map((r) => ({ x: r.x, y: r.y, w: r.w, h: 1, fill: r.fill }));
}
