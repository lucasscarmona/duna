/*
 * Mapa da jornada: o nível leva o personagem por marcos do deserto. É só visual:
 * nada aqui dá XP ou Âmbar.
 */

export type LandmarkArt =
  | 'acampamento'
  | 'poco'
  | 'canion'
  | 'oasis'
  | 'ruinas'
  | 'cidade'
  | 'dunas'
  | 'grande-oasis'
  | 'observatorio'
  | 'coracao';

export interface Landmark {
  level: number;
  art: LandmarkArt;
  name: string;
  text: string;
}

export const LANDMARKS: readonly Landmark[] = [
  { level: 1, art: 'acampamento', name: 'Acampamento', text: 'Onde toda jornada começa: uma fogueira, uma tenda e vontade de ir longe.' },
  { level: 3, art: 'poco', name: 'Poço de pedra', text: 'Água fresca para quem manteve o ritmo nos primeiros dias.' },
  { level: 5, art: 'canion', name: 'Cânion vermelho', text: 'Paredes altas que guardam o eco de cada tarefa feita.' },
  { level: 10, art: 'oasis', name: 'Oásis das palmeiras', text: 'Sombra, tâmaras e um bom lugar para olhar o caminho já feito.' },
  { level: 15, art: 'ruinas', name: 'Ruínas antigas', text: 'Pedras de quem passou antes. Constância também vira história.' },
  { level: 20, art: 'cidade', name: 'Cidade das caravanas', text: 'Mercadores do deserto todo param aqui. Você virou parte da rota.' },
  { level: 25, art: 'dunas', name: 'Dunas cantantes', text: 'Quando o vento passa, a areia canta. Poucos chegam a ouvir.' },
  { level: 30, art: 'grande-oasis', name: 'Grande oásis', text: 'O maior lago do deserto, onde os hábitos viram natureza.' },
  { level: 40, art: 'observatorio', name: 'Observatório das estrelas', text: 'Daqui dá para ver o mapa inteiro do céu e da sua rotina.' },
  { level: 50, art: 'coracao', name: 'Coração das dunas', text: 'O ponto mais fundo do deserto. A jornada continua, mas você chegou.' },
];

export interface JourneyState {
  /** Último marco alcançado. */
  current: Landmark;
  /** Próximo marco (null depois do último). */
  next: Landmark | null;
  /** Posição no caminho: índice do marco atual mais a fração até o próximo (0 a LANDMARKS.length - 1). */
  position: number;
  /** Níveis que faltam para o próximo marco. */
  levelsToNext: number;
}

/** Onde o personagem está no mapa, a partir do nível e do progresso dentro dele (0 a 1). */
export function journeyState(level: number, levelPct = 0): JourneyState {
  let i = 0;
  while (i + 1 < LANDMARKS.length && LANDMARKS[i + 1].level <= level) i++;
  const current = LANDMARKS[i];
  const next = LANDMARKS[i + 1] ?? null;
  if (!next) return { current, next, position: i, levelsToNext: 0 };
  const pct = Math.min(1, Math.max(0, levelPct));
  const frac = (level - current.level + pct) / (next.level - current.level);
  return { current, next, position: i + Math.min(0.999, frac), levelsToNext: next.level - level };
}

/** Marcos alcançados ao subir de `from` para `to`. */
export function landmarksBetween(from: number, to: number): Landmark[] {
  return LANDMARKS.filter((l) => l.level > from && l.level <= to);
}
