/**
 * The vocabulary used to describe cards as data. Nothing in here knows about specific cards:
 * a card is a set of stats plus abilities assembled from the primitives below.
 */

export type Color = 'blue' | 'red' | 'yellow' | 'white';
export type CardType = 'hero' | 'equipment' | 'consumable' | 'move';

/** Matches a card by its printed characteristics, wherever it is. "item" covers both item types. */
export interface CardMatch {
  type?: CardType | 'item';
  color?: Color;
  archetype?: string;
  /** Text that is part of the card's name. */
  nameIncludes?: string;
}

/** Matches a card on the field, from the point of view of the ability's controller. */
export interface FieldFilter extends CardMatch {
  controller?: 'you' | 'opponent';
  tapped?: boolean;
  maxSpeed?: number;
  minSpeed?: number;
  /** Only heroes slower than the hero using the ability. */
  slowerThanSource?: true;
  /** "Another": excludes the card using the ability. */
  excludeSource?: true;
  /** Only heroes that hold no equipment. */
  unequipped?: true;
  /** Only equipment that some other hero of the same controller could hold. */
  movable?: true;
}

export type TargetSource =
  | { from: 'field'; filter: FieldFilter }
  | { from: 'yourDiscard'; filter: CardMatch; playableForFree?: true }
  /** Heroes that can legally receive the equipment chosen as the previous target. */
  | { from: 'newHost' }
  | { from: 'yourEmeraldDiscard' };

export type TargetSpec = TargetSource & {
  prompt: string;
  /** Defaults to 1. */
  max?: number;
};

/** Which cards an effect applies to. */
export type Selector = 'source' | 'host' | 'targets' | { all: FieldFilter };

export type Effect =
  | { kind: 'draw'; count: number }
  | { kind: 'chooseDiscardFromHand' }
  /** Rings gained at the start of the player's next turn, after the minimum is applied. */
  | { kind: 'gainRingsNextTurn'; amount: number }
  | { kind: 'discardFromField'; cards: Selector }
  | { kind: 'returnToHand'; cards: Selector }
  | { kind: 'tap'; cards: Selector }
  | { kind: 'untap'; cards: Selector }
  /** The next time the cards would untap, they stay tapped instead. */
  | { kind: 'preventNextUntap'; cards: Selector }
  /** Lasts until the end of the turn, or until the start of the player's next turn. */
  | { kind: 'addSpeed'; cards: Selector; amount: number; until?: 'yourNextTurn' }
  /** The source takes over the target's current speed. */
  | { kind: 'copySpeed' }
  | { kind: 'addAttack' }
  | { kind: 'addHit' }
  | { kind: 'makeNextAttackUnblockable'; scope: 'source' | 'player' }
  | { kind: 'searchDeck'; match: CardMatch; prompt: string }
  | { kind: 'takeFromTop'; count: number; match: CardMatch; prompt: string }
  | { kind: 'shuffleHandIntoDeck' }
  /** Moves the first target (an equipment) to the second target (a hero). */
  | { kind: 'moveEquipment' }
  | { kind: 'playTargetMoveForFree' }
  | { kind: 'resolveTargetEmerald' }
  | { kind: 'improveNextTurnDraw' }
  /** Makes the player's matching cards cost less until the end of the turn. */
  | ({ kind: 'reduceCosts' } & CostReduction);

export interface CostReduction {
  match: CardMatch;
  amount: number;
  minimum: number;
}

export interface Ability {
  targets?: readonly TargetSpec[];
  effects: readonly Effect[];
}

/** An ability its controller can activate during their main phase. */
export interface ActionDef extends Ability {
  id: string;
  name: string;
  cost: number;
  text: string;
  /** Defaults to once per turn; "discard this card" abilities have no other limit. */
  unlimited?: true;
}

/** Continuous modifiers that apply while the card is on the field. */
export type StaticEffect =
  /** On a hero it applies to itself, on an equipment to its host. */
  | { kind: 'battleSpeed'; role: BattleRole; amount: number }
  | ({ kind: 'costReduction' } & CostReduction)
  | { kind: 'canNegateAttacks' };

export type BattleRole = 'attacking' | 'blocking';

interface CardBase {
  id: string;
  name: string;
  /** For tight spaces, when the name is long. */
  shortName?: string;
  color: Color;
  cost: number;
  /** Rules text other than the actions, which carry their own text. */
  text: string;
  /** Optional path of a local image shown in the art area. */
  image?: string;
  /** Resolves when the card is played (or enters the field, for heroes and equipment). */
  play?: Ability;
  statics?: readonly StaticEffect[];
}

export interface HeroDef extends CardBase {
  type: 'hero';
  archetype: string;
  speed: number;
  drops: number;
  actions?: readonly ActionDef[];
}

export interface EquipmentDef extends CardBase {
  type: 'equipment';
  /** Restricts which heroes can hold it. */
  hostArchetype?: string;
  actions?: readonly ActionDef[];
}

export interface SpellDef extends CardBase {
  type: 'consumable' | 'move';
  play: Ability;
  /** Number of cards that must be discarded from hand as an additional cost. */
  discardCost?: number;
}

export type CardDef = HeroDef | EquipmentDef | SpellDef;
