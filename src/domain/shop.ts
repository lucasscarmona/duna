import type { CharacterLook, LedgerEntry } from './types';

/** Onde o item aparece no personagem. */
export type ShopSlot = 'hat' | 'accessory' | 'pet' | 'scene';

export interface ShopItem {
  id: string;
  slot: ShopSlot;
  name: string;
  description: string;
  price: number;
  /** Nível mínimo para comprar. */
  minLevel: number;
}

export const SHOP_SLOTS: { id: ShopSlot; name: string; empty: string }[] = [
  { id: 'hat', name: 'Chapéus', empty: 'Sem chapéu' },
  { id: 'accessory', name: 'Acessórios', empty: 'Sem acessório' },
  { id: 'pet', name: 'Companheiros', empty: 'Sem companheiro' },
  { id: 'scene', name: 'Cenários', empty: 'Crepúsculo' },
];

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'chapeu-palha', slot: 'hat', name: 'Chapéu de palha', description: 'Aba larga para o sol do meio-dia.', price: 150, minLevel: 1 },
  { id: 'coroa-flores', slot: 'hat', name: 'Coroa de flores', description: 'Flores colhidas na beira do oásis.', price: 220, minLevel: 3 },
  { id: 'capacete-explorador', slot: 'hat', name: 'Capacete de explorador', description: 'Para quem vai longe pelas dunas.', price: 320, minLevel: 6 },
  { id: 'coroa-ambar', slot: 'hat', name: 'Coroa de âmbar', description: 'Só para quem já viu muitas luas no deserto.', price: 900, minLevel: 20 },

  { id: 'oculos-sol', slot: 'accessory', name: 'Óculos de sol', description: 'Areia brilhando? Nem pisca.', price: 120, minLevel: 1 },
  { id: 'colar-ambar', slot: 'accessory', name: 'Colar de âmbar', description: 'Uma gota de âmbar presa num cordão.', price: 180, minLevel: 2 },
  { id: 'cajado', slot: 'accessory', name: 'Cajado de viajante', description: 'Apoio firme para subir as dunas.', price: 260, minLevel: 4 },
  { id: 'lanterna', slot: 'accessory', name: 'Lanterna', description: 'Uma luz quente para as noites longas.', price: 340, minLevel: 8 },

  { id: 'escaravelho', slot: 'pet', name: 'Escaravelho dourado', description: 'Pequeno, brilhante e sempre por perto.', price: 250, minLevel: 1 },
  { id: 'feneco', slot: 'pet', name: 'Feneco', description: 'A raposinha do deserto, de orelhas enormes.', price: 450, minLevel: 3 },
  { id: 'falcao', slot: 'pet', name: 'Falcão', description: 'Voa alto e enxerga o caminho de longe.', price: 650, minLevel: 10 },

  { id: 'noite-estrelada', slot: 'scene', name: 'Noite estrelada', description: 'O céu limpo, cheio de estrelas.', price: 250, minLevel: 2 },
  { id: 'amanhecer', slot: 'scene', name: 'Amanhecer', description: 'O sol nascendo atrás das dunas.', price: 320, minLevel: 4 },
  { id: 'oasis', slot: 'scene', name: 'Oásis', description: 'Palmeiras e água fresca no meio da areia.', price: 480, minLevel: 7 },
];

const ITEM_BY_ID = new Map(SHOP_ITEMS.map((i) => [i.id, i]));

export function shopItem(id: string | null | undefined): ShopItem | undefined {
  return id ? ITEM_BY_ID.get(id) : undefined;
}

/** Ids dos itens que a pessoa já comprou. */
export function ownedItems(ledger: Record<string, LedgerEntry>): Set<string> {
  const owned = new Set<string>();
  for (const e of Object.values(ledger)) if (!e.deletedAt && e.source === 'loja') owned.add(e.sourceId);
  return owned;
}

/** O que está no personagem, só com itens que existem e foram comprados. */
export function equippedLook(look: CharacterLook, owned: Set<string>): CharacterLook {
  const keep = (slot: ShopSlot) => {
    const id = look[slot];
    const item = shopItem(id);
    return item && item.slot === slot && owned.has(item.id) ? item.id : null;
  };
  return { ...look, hat: keep('hat'), accessory: keep('accessory'), pet: keep('pet'), scene: keep('scene') };
}

/* Escudos da sequência */

export const SHIELD_PRICE = 100;
/** Quantos escudos dá para guardar ao mesmo tempo. */
export const SHIELD_MAX = 2;

/** Datas (dia lógico) em que cada escudo foi comprado. */
export function shieldPurchaseDates(ledger: Record<string, LedgerEntry>): string[] {
  const dates: string[] = [];
  for (const e of Object.values(ledger)) if (!e.deletedAt && e.source === 'escudo') dates.push(e.date);
  return dates;
}

/* Recompensas pessoais */

export const REWARD_PRICE_MIN = 10;
export const REWARD_PRICE_MAX = 5000;
export const REWARD_TITLE_MAX = 40;

export const REWARD_EMOJIS = ['🎬', '🍫', '🎮', '🍕', '☕', '🍦', '📚', '🎧', '🛍️', '🛁', '😴', '🎟️', '🌳', '📱', '🍿', '🎁'];

export const REWARD_SUGGESTIONS: { title: string; emoji: string; price: number }[] = [
  { title: '1 episódio de série', emoji: '🎬', price: 80 },
  { title: 'Doce favorito', emoji: '🍫', price: 60 },
  { title: '1 hora de videogame', emoji: '🎮', price: 120 },
  { title: 'Pedir comida', emoji: '🍕', price: 300 },
];

export function clampRewardPrice(value: number): number {
  if (!Number.isFinite(value)) return REWARD_PRICE_MIN;
  return Math.min(REWARD_PRICE_MAX, Math.max(REWARD_PRICE_MIN, Math.round(value)));
}
