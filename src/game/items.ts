/*
 * Itens da loja em pixel art. Cada camada é desenhada por cima do personagem
 * (chapéus e acessórios, nas coordenadas do sprite 16 × 19) ou no cenário
 * (companheiros, nas coordenadas da cena 48 × 36). "." é transparente.
 */

export interface PixelLayer {
  x: number;
  y: number;
  rows: string[];
  palette: Record<string, string>;
  opacity?: number;
}

const OUTLINE = '#1A1411';

/* Chapéus (o topo da cabeça fica nas linhas 0 a 4; dá para subir até −2) */

const HATS: Record<string, PixelLayer[]> = {
  'chapeu-palha': [
    {
      x: 0,
      y: -2,
      rows: [
        '......oooo......',
        '.....oaaaao.....',
        '....oaaaaaAo....',
        '....orrrrrro....',
        '.ooaaaaaaaaaaoo.',
        'oaaaaaaaaaaaaaAo',
        '.ooAAAAAAAAAAoo.',
      ],
      palette: { o: OUTLINE, a: '#E8C77B', A: '#C49A4E', r: '#C2592B' },
    },
  ],
  'coroa-flores': [
    {
      x: 0,
      y: -1,
      rows: [
        '....p..y..w.....',
        '...pPgyYgwWgp...',
        '..gggGgggGgggg..',
      ],
      palette: { g: '#3E9B5A', G: '#2B7442', p: '#F29BB8', P: '#E8799F', y: '#FFE08A', Y: '#F2B84B', w: '#FFF6E6', W: '#D9D2C3' },
    },
  ],
  'capacete-explorador': [
    {
      x: 0,
      y: -2,
      rows: [
        '.....oooooo.....',
        '....okkkkkKo....',
        '...okkkkkkkKo...',
        '...okkkkkkkKo...',
        '..orrrrrrrrrro..',
        '.okkkkkkkkkkkKo.',
        '..oooooooooooo..',
      ],
      palette: { o: OUTLINE, k: '#D8C08A', K: '#B49B62', r: '#6A4329' },
    },
  ],
  'coroa-ambar': [
    {
      x: 0,
      y: -2,
      rows: [
        '...o...o...o....',
        '..oyo.oyo.oyo...',
        '..oyyoyayoyyo...',
        '..oyyyyyyyyyo...',
        '..oYaYYaYYaYo...',
        '..ooooooooooo...',
      ],
      palette: { o: OUTLINE, y: '#F2C760', Y: '#C9962E', a: '#E07B24' },
    },
  ],
};

/* Acessórios */

const ACCESSORIES: Record<string, { back?: PixelLayer[]; front: PixelLayer[] }> = {
  'oculos-sol': {
    front: [
      {
        x: 0,
        y: 6,
        rows: ['...oLlLooLlLo...', '....LLL..LLL....'],
        palette: { o: OUTLINE, L: '#1E2233', l: '#5E6B8C' },
      },
    ],
  },
  'colar-ambar': {
    front: [
      {
        x: 0,
        y: 11,
        rows: ['.......dd.......', '.......aA.......', '.......AA.......'],
        palette: { d: '#7A5232', a: '#F6B858', A: '#D9822B' },
      },
    ],
  },
  cajado: {
    front: [
      {
        x: 0,
        y: 1,
        rows: [
          '.............oo.',
          '............oaao',
          '............oaAo',
          '.............oo.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '............ssd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............wd.',
          '.............dd.',
        ],
        palette: { o: OUTLINE, a: '#7FD8C6', A: '#3BB9A1', w: '#A97548', d: '#6A4329', s: 'skin' },
      },
    ],
  },
  lanterna: {
    back: [
      {
        x: 11,
        y: 12,
        rows: ['..ggg..', '.ggggg.', 'ggggggg', '.ggggg.', '..ggg..'],
        palette: { g: '#FFD27A' },
        opacity: 0.22,
      },
    ],
    front: [
      {
        x: 0,
        y: 12,
        rows: ['.............o..', '............soo.', '............oYYo', '............oyyo', '.............oo.'],
        palette: { o: OUTLINE, Y: '#FFF1C8', y: '#FFC75A', s: 'skin' },
      },
    ],
  },
};

/* Companheiros (coordenadas da cena; o chão é calculado em renderAvatar) */

export interface PetArt {
  layer: PixelLayer;
  /** Em pé no chão (y calculado) ou voando (y fixo). */
  ground: boolean;
}

const PETS: Record<string, PetArt> = {
  escaravelho: {
    ground: true,
    layer: {
      x: 34,
      y: 0,
      rows: ['o....o', '.oooo.', 'oGgGGo', 'oGGYGo', '.o..o.'],
      palette: { o: OUTLINE, G: '#E9B85C', g: '#FFF1C8', Y: '#B8862F' },
    },
  },
  feneco: {
    ground: true,
    layer: {
      x: 33,
      y: 0,
      rows: [
        'oo.......oo.',
        'oeo.....oeo.',
        'oeeo...oeeo.',
        '.oeeoooeeo..',
        '.offfffffo..',
        '.ofkfffkfo..',
        '..offnffo...',
        '...owwwo....',
        '..offwffo...',
        '..offwffo.oo',
        '..offwffoowo',
        '..ofofofoo..',
      ],
      palette: { o: OUTLINE, e: '#E9A08F', f: '#E8C48A', k: OUTLINE, n: '#3A2520', w: '#FFF1DC' },
    },
  },
  falcao: {
    ground: false,
    layer: {
      x: 4,
      y: 3,
      rows: ['oo.......oo', '.ooo...ooo.', '..obo.obo..', '...obbbo...', '....oyo....', '.....o.....'],
      palette: { o: '#2A1E1A', b: '#6B4A35', y: '#E9B85C' },
    },
  },
};

export function hatLayers(id: string | null | undefined): PixelLayer[] {
  return (id && HATS[id]) || [];
}

export function accessoryLayers(id: string | null | undefined): { back: PixelLayer[]; front: PixelLayer[] } {
  const a = id ? ACCESSORIES[id] : undefined;
  return { back: a?.back ?? [], front: a?.front ?? [] };
}

export function petArt(id: string | null | undefined): PetArt | null {
  return (id && PETS[id]) || null;
}
