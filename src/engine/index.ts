/** Public surface of the rules engine. */
export { cardActions, cardDef, fullName, type DefId } from './cards';
export { DECK_IDS, deckList, type DeckId } from './cards/decks';
export type { Ability, ActionDef, CardDef, Color } from './cards/schema';
export { applyCommand, type Command, type CommandResult, type Defense } from './commands';
export { EMERALD_COLORS, EMERALDS, type EmeraldColor } from './emeralds';
export type { RuleIssue } from './errors';
export { redactEvent, type BlockOutcome, type CardRef, type GameEvent } from './events';
export type { ActionOption, AttackOption, DefenseOptions, PlayOption, TargetStep } from './options';
export { createGame, type GameConfig } from './setup';
export { RULES, type CardId, type GameState, type PlayerId } from './state';
export { viewFor, type DecisionView, type FieldCardView, type GameView, type PlayerView } from './view';
