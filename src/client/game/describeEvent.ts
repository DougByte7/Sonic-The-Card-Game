import { EMERALDS, RULES, type CardRef, type GameEvent } from '../../engine';
import { shortName } from '../cards/cardText';
import { listNames, plural, type Names } from './names';

const cards = (refs: readonly CardRef[]) => listNames(refs.map(({ def }) => shortName(def)));

/** One line of the event log, or null for events that need no line of their own. */
export function describeEvent(event: GameEvent, names: Names): string | null {
  switch (event.type) {
    case 'gameStarted':
      return `The game begins. Turn order: ${listNames(event.order.map((id) => names.object(id)))}.`;
    case 'mulliganTaken':
      return `${names.does(event.player, 'mulligan')} into ${plural(event.cards, 'new card')}.`;
    case 'handKept':
      return `${names.does(event.player, 'keep')} the opening hand.`;
    case 'turnStarted':
      return `Turn ${event.turn}: ${names.subject(event.player)}`;
    case 'cardsDrawn':
      return `${names.does(event.player, 'draw')} ${event.cards ? cards(event.cards) : plural(event.count, 'card')}.`;
    case 'cardsRevealed':
      return `${names.does(event.player, 'reveal')} ${event.cards.length > 0 ? cards(event.cards) : 'no cards: the deck is empty'}.`;
    case 'cardTaken': {
      const card = event.card ? shortName(event.card.def) : 'nothing';
      return `${names.does(event.player, 'take')} ${card} from ${event.from === 'search' ? 'the deck' : 'the top of the deck'}.`;
    }
    case 'cardPlayed': {
      const target = event.targets.length > 0 ? ` on ${cards(event.targets)}` : '';
      const discount = event.discount ? `, discarding ${shortName(event.discount.def)}` : '';
      const payment = event.free ? 'for free' : `for ${plural(event.ringsPaid, 'ring')}${discount}`;
      return `${names.does(event.player, 'play')} ${shortName(event.card.def)}${target} ${payment}.`;
    }
    case 'actionUsed': {
      const target = event.targets.length > 0 ? ` on ${cards(event.targets)}` : '';
      const ability = event.action === 'Active' ? '' : `: ${event.action}`;
      return `${names.does(event.player, 'use')} ${shortName(event.card.def)}${ability}${target}.`;
    }
    case 'ringsGained':
      return `${names.does(event.player, 'gain')} ${plural(event.amount, 'ring')}.`;
    case 'cardDiscarded':
      return `${shortName(event.card.def)} is discarded from ${names.possessive(event.card.owner)} ${event.from}.`;
    case 'cardReturned':
      return `${shortName(event.card.def)} returns to ${names.possessive(event.card.owner)} hand.`;
    case 'cardTapped':
      return `${shortName(event.card.def)} (${names.object(event.card.owner)}) becomes tapped.`;
    case 'cardUntapped':
      return `${shortName(event.card.def)} (${names.object(event.card.owner)}) untaps.`;
    case 'speedChanged':
      return `${shortName(event.card.def)} now has ${event.speed} Speed.`;
    case 'equipmentMoved':
      return `${shortName(event.card.def)} moves to ${shortName(event.host.def)}.`;
    case 'attackDeclared':
      return `${names.does(event.player, 'attack')} ${names.object(event.defender)} with ${shortName(event.attacker.def)} (${event.speed} Speed)${event.unblockable ? '. It cannot be blocked' : ''}.`;
    case 'attackNegated':
      return `${names.does(event.player, 'negate')} the attack with a ${shortName(event.shield.def)}.`;
    case 'attackBlocked': {
      const blocker = shortName(event.blocker.def);
      if (event.outcome === 'ringsGained') return `${names.does(event.player, 'block')} with ${blocker}.`;
      const speeds = `${event.attackerSpeed} against ${event.blockerSpeed} Speed`;
      const loser = event.outcome === 'blockerDiscarded' ? blocker : shortName(event.attacker.def);
      return `${names.does(event.player, 'block')} with tapped ${blocker}: ${speeds}, so ${loser} loses.`;
    }
    case 'hitTaken':
      return `${names.does(event.player, 'take')} a hit: ${event.damage} of ${RULES.lethalDamage} damage.`;
    case 'emeraldRevealed':
      return `${names.does(event.player, 'reveal')} the ${EMERALDS[event.emerald].name}.`;
    case 'emeraldResolved':
      return `${names.does(event.player, 'resolve')} the ${EMERALDS[event.emerald].name}.`;
    case 'emeraldDeclined':
      return `${names.does(event.player, 'leave')} the ${EMERALDS[event.emerald].name} unresolved.`;
    case 'abilityCancelled':
      return `${names.does(event.player, 'choose')} no target for ${event.label}.`;
    case 'playerEliminated': {
      const reasons = { damage: `${RULES.lethalDamage} damage`, emptyDeck: 'no cards left to draw', conceded: 'conceded' };
      return `${names.does(event.player, 'are', 'is')} eliminated (${reasons[event.reason]}).`;
    }
    case 'gameWon':
      return `${names.does(event.player, 'win')} the game!`;
    case 'deckShuffled':
      return null;
  }
}
