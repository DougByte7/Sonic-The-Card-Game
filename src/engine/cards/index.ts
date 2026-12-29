import { BLUE_CARDS } from './blue';
import { NEUTRAL_CARDS } from './neutral';
import { RED_CARDS } from './red';
import type { ActionDef, CardDef, CardMatch } from './schema';
import { YELLOW_CARDS } from './yellow';

const ALL_CARDS = [...BLUE_CARDS, ...RED_CARDS, ...YELLOW_CARDS, ...NEUTRAL_CARDS];

export type DefId = (typeof ALL_CARDS)[number]['id'];

const CARDS_BY_ID: ReadonlyMap<string, CardDef> = new Map(ALL_CARDS.map((card) => [card.id, card]));

export function cardDef(id: DefId): CardDef {
  const def = CARDS_BY_ID.get(id);
  if (!def) throw new Error(`Unknown card definition: ${id}`);
  return def;
}

export function cardActions(def: CardDef): readonly ActionDef[] {
  return def.type === 'hero' || def.type === 'equipment' ? (def.actions ?? []) : [];
}

function isItem(def: CardDef): boolean {
  return def.type === 'equipment' || def.type === 'consumable';
}

/** The name as printed, including the archetype of heroes ("Sonic, The Hedgehog"). */
export function fullName(def: CardDef): string {
  return def.type === 'hero' ? `${def.name}, ${def.archetype}` : def.name;
}

export function matchesCard(def: CardDef, match: CardMatch): boolean {
  if (match.type === 'item' ? !isItem(def) : match.type && def.type !== match.type) return false;
  if (match.color && def.color !== match.color) return false;
  if (match.archetype && (def.type !== 'hero' || def.archetype !== match.archetype)) return false;
  if (match.nameIncludes && !def.name.includes(match.nameIncludes)) return false;
  return true;
}
