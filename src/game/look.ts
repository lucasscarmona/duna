import { shopItem, type ShopSlot } from '../domain/shop';
import type { CharacterLook } from '../domain/types';
import { HAIR_COLORS, HAIR_STYLES, SCARVES, SKINS, TUNICS } from './sprites';

const BASE: CharacterLook = { skin: 1, hairStyle: 'curto', hairColor: 1, tunic: 2, scarf: 0, hat: null, accessory: null, pet: null, scene: null };

function index(value: unknown, size: number, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < size ? value : fallback;
}

function item(value: unknown, slot: ShopSlot): string | null {
  const found = typeof value === 'string' ? shopItem(value) : undefined;
  return found && found.slot === slot ? found.id : null;
}

/**
 * Visual de outra pessoa (veio do servidor): só aceita cores e itens que
 * existem nesta versão do app. O resto volta ao padrão, sem quebrar o desenho.
 */
export function safeLook(visual: unknown): CharacterLook {
  const v = (visual && typeof visual === 'object' ? visual : {}) as Record<string, unknown>;
  const style = HAIR_STYLES.find((h) => h.id === v.hairStyle)?.id ?? BASE.hairStyle;
  return {
    skin: index(v.skin, SKINS.length, BASE.skin),
    hairStyle: style,
    hairColor: index(v.hairColor, HAIR_COLORS.length, BASE.hairColor),
    tunic: index(v.tunic, TUNICS.length, BASE.tunic),
    scarf: index(v.scarf, SCARVES.length, BASE.scarf),
    hat: item(v.hat, 'hat'),
    accessory: item(v.accessory, 'accessory'),
    pet: item(v.pet, 'pet'),
    scene: item(v.scene, 'scene'),
  };
}
