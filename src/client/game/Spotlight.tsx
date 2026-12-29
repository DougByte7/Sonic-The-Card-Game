import { EMERALDS, RULES, type CardRef, type GameEvent } from '../../engine';
import { CardFace } from '../cards/CardFace';
import { copyName, shortName } from '../cards/cardText';
import { Emerald } from '../ui/Emerald';
import { useTable } from './TableContext';

/** Shows an important event large, over the table. The log announces it to screen readers. */
export function Spotlight({ event }: { event: GameEvent }) {
  return (
    <div className="spotlight" aria-hidden>
      <SpotlightContent event={event} />
    </div>
  );
}

function SpotlightContent({ event }: { event: GameEvent }) {
  const { names } = useTable();
  switch (event.type) {
    case 'turnStarted':
      return <Headline title={`${names.possessive(event.player)} turn`} />;
    case 'cardPlayed':
      return (
        <>
          <SpotlightCard card={event.card} />
          <Headline title={shortName(event.card.def)} detail={`${names.does(event.player, 'play')} it${event.free ? ' for free' : ''}`} />
        </>
      );
    case 'cardsRevealed':
      return (
        <div className="spotlight__reveal">
          {event.cards.map((card) => (
            <SpotlightCard key={card.id} card={card} />
          ))}
          <Headline title="Revealed" detail={`${names.does(event.player, 'use')} the Blue Emerald`} />
        </div>
      );
    case 'attackDeclared':
      return (
        <>
          <SpotlightCard card={event.attacker} speed={event.speed} />
          <Headline title="Attack!" detail={`${names.does(event.player, 'attack')} ${names.object(event.defender)}${event.unblockable ? '. Cannot be blocked' : ''}`} />
        </>
      );
    case 'attackNegated':
      return (
        <>
          <SpotlightCard card={event.shield} />
          <Headline title="Negated" detail={`${names.does(event.player, 'use')} a Shield`} />
        </>
      );
    case 'attackBlocked': {
      const attacker = `${names.possessive(event.attacker.owner)} ${copyName(event.attacker)}`;
      const blocker = `${names.possessive(event.blocker.owner)} ${copyName(event.blocker)}`;
      const detail = {
        ringsGained: `${blocker} becomes tapped. No hit.`,
        blockerDiscarded: `${attacker} is faster: ${blocker} is discarded`,
        attackerDiscarded: `${attacker} is not faster: ${attacker} is discarded`,
      }[event.outcome];
      return (
        <>
          <SpotlightCard card={event.attacker} speed={event.attackerSpeed} isLoser={event.outcome === 'attackerDiscarded'} />
          <Headline title="Blocked" detail={detail} />
          <SpotlightCard card={event.blocker} speed={event.blockerSpeed} isLoser={event.outcome === 'blockerDiscarded'} />
        </>
      );
    }
    case 'hitTaken':
      return <Headline title="Hit!" detail={`${names.does(event.player, 'have', 'has')} ${event.damage} of ${RULES.lethalDamage} damage`} />;
    case 'emeraldRevealed':
      return (
        <>
          <Emerald color={event.emerald} size="large" />
          <Headline title={EMERALDS[event.emerald].name} detail={EMERALDS[event.emerald].text} />
        </>
      );
    case 'playerEliminated':
      return <Headline title="Eliminated" detail={`${names.does(event.player, 'are', 'is')} out of the game`} />;
    default:
      return null;
  }
}

function Headline({ title, detail }: { title: string; detail?: string }) {
  return (
    <div className="headline">
      <strong>{title}</strong>
      {detail && <span>{detail}</span>}
    </div>
  );
}

function SpotlightCard({ card, speed, isLoser = false }: { card: CardRef; speed?: number; isLoser?: boolean }) {
  return (
    <div className="card-frame spotlight__card" data-loser={isLoser || undefined}>
      <CardFace id={card.def} copy={card.copy} speed={speed} />
    </div>
  );
}
