import type { CardDef, Color, DefId } from '../../engine';
import { cardDef, fullName } from '../../engine';

/** Each color has its own shape, so color is never the only indicator. */
export const COLOR_SYMBOLS: Record<Color, string> = { blue: '●', red: '▲', yellow: '■', white: '◇' };

export const COLOR_NAMES: Record<Color, string> = { blue: 'Blue', red: 'Red', yellow: 'Yellow', white: 'White' };

const TYPE_NAMES: Record<CardDef['type'], string> = {
  hero: 'Hero',
  equipment: 'Item · Equipment',
  consumable: 'Item · Consumable',
  move: 'Move',
};

export function typeLine(def: CardDef): string {
  return `${COLOR_NAMES[def.color]} ${TYPE_NAMES[def.type]}`;
}

export function cardName(id: DefId): string {
  return fullName(cardDef(id));
}

/** Short name for tight spaces, without the archetype. */
export function shortName(id: DefId): string {
  return cardDef(id).name;
}
