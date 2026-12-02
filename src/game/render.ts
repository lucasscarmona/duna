import type { CharacterLook } from '../domain/types';
import { accessoryLayers, hatLayers, petArt, type PixelLayer } from './items';
import {
  GROUND,
  groundAt,
  SCENE_H,
  SCENE_W,
  sceneRects,
  sceneTheme,
  SKINS,
  SPRITE_H,
  spritePalette,
  spriteRows,
  toRects,
  type SceneRect,
} from './sprites';

export type AvatarVariant = 'full' | 'bust' | 'scene';

export interface AvatarRender {
  viewBox: string;
  rects: SceneRect[];
}

/** Onde o personagem fica na cena. */
const SCENE_X = 16;
const SCENE_Y = GROUND - SPRITE_H;

function rowsToRects(rows: string[], palette: Record<string, string>, dx: number, dy: number, opacity?: number): SceneRect[] {
  return toRects(rows, palette, dx, dy).map((r) => ({ x: r.x, y: r.y, w: r.w, h: 1, fill: r.fill, opacity }));
}

function layerRects(layer: PixelLayer, dx: number, dy: number, skin: string): SceneRect[] {
  const palette: Record<string, string> = {};
  for (const [k, v] of Object.entries(layer.palette)) palette[k] = v === 'skin' ? skin : v;
  return rowsToRects(layer.rows, palette, layer.x + dx, layer.y + dy, layer.opacity);
}

/** Personagem e itens que vão no corpo, a partir de (dx, dy). */
function characterRects(look: CharacterLook, dx: number, dy: number, maxRow = SPRITE_H): SceneRect[] {
  const skin = (SKINS[look.skin] ?? SKINS[0]).s;
  const accessory = accessoryLayers(look.accessory);
  return [
    ...accessory.back.flatMap((l) => layerRects(l, dx, dy, skin)),
    ...rowsToRects(spriteRows(look.hairStyle).slice(0, maxRow), spritePalette(look), dx, dy),
    ...accessory.front.flatMap((l) => layerRects(l, dx, dy, skin)),
    ...hatLayers(look.hat).flatMap((l) => layerRects(l, dx, dy, skin)),
  ];
}

/**
 * Tudo o que compõe o avatar, em retângulos de pixel.
 * full: corpo inteiro · bust: rosto e ombros · scene: no deserto, com companheiro.
 */
export function renderAvatar(look: CharacterLook, variant: AvatarVariant): AvatarRender {
  if (variant === 'bust') {
    const [sky, low] = sceneTheme(look.scene).bust;
    return {
      viewBox: '0 -2 16 16',
      rects: [
        { x: 0, y: -2, w: 16, h: 16, fill: sky },
        { x: 0, y: 11, w: 16, h: 3, fill: low },
        ...characterRects(look, 0, 0, 14).filter((r) => r.y < 14),
      ],
    };
  }

  if (variant === 'full') return { viewBox: '0 -2 16 21', rects: characterRects(look, 0, 0) };

  const rects: SceneRect[] = [...sceneRects(look.scene)];
  const pet = petArt(look.pet);
  const skin = (SKINS[look.skin] ?? SKINS[0]).s;
  let petRects: SceneRect[] = [];
  if (pet) {
    const { layer } = pet;
    let dy = 0;
    if (pet.ground) {
      const width = Math.max(...layer.rows.map((r) => r.length));
      const bottom = groundAt(layer.x + Math.floor(width / 2)) - 1;
      dy = bottom - (layer.rows.length - 1) - layer.y;
    }
    petRects = layerRects(layer, 0, dy, skin);
  }
  if (pet && !pet.ground) rects.push(...petRects);
  rects.push(...characterRects(look, SCENE_X, SCENE_Y));
  if (pet?.ground) rects.push(...petRects);
  return { viewBox: `0 0 ${SCENE_W} ${SCENE_H}`, rects };
}
