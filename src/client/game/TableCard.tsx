import type { ReactNode } from 'react';
import { cardDef, type CardRef } from '../../engine';
import { CardFace } from '../cards/CardFace';
import { cardName, typeLine } from '../cards/cardText';
import { Icon } from '../ui/Icon';
import { useTable } from './TableContext';

interface TableCardProps {
  card: CardRef;
  speed?: number;
  cost?: number;
  tapped?: boolean;
  /** The card will stay tapped the next time it would untap. */
  staysTapped?: boolean;
  /** Marks what the viewer can do with the card right now. */
  ready?: { label: string; icon?: 'attack' | 'ability' }[];
  /** Shows the card as a slim label instead of a full face. */
  asLabel?: boolean;
}

/** A card on the table: it can be inspected, and picked when it is a legal choice. */
export function TableCard({ card, speed, cost, tapped = false, staysTapped = false, ready = [], asLabel = false }: TableCardProps) {
  const { selection, inspected, onCardClick, onCardHover } = useTable();
  const def = cardDef(card.def);
  const isChoosing = selection?.onTable === true;
  const isOption = isChoosing && selection.options.includes(card.id);
  const isPicked = isOption && selection.picked.includes(card.id);

  const description = [
    `${cardName(card.def)} #${card.copy}`,
    typeLine(def),
    def.type === 'hero' && `${speed ?? def.speed} speed`,
    tapped && 'tapped',
    staysTapped && 'stays tapped the next time it would untap',
    isOption && (isPicked ? 'chosen' : 'legal choice'),
    ...ready.map(({ label }) => label),
  ].filter(Boolean);

  const badge: ReactNode = isOption ? (isPicked ? '✓ Chosen' : 'Choose') : staysTapped ? 'Stays tapped' : tapped ? 'Tapped' : null;

  return (
    <button
      type="button"
      className={asLabel ? `equipment equipment--${def.color}` : 'table-card'}
      data-card={card.id}
      data-owner={card.owner}
      data-tapped={tapped || undefined}
      data-stays-tapped={staysTapped || undefined}
      data-option={isOption || undefined}
      data-picked={isPicked || undefined}
      data-dimmed={(isChoosing && !isOption) || undefined}
      data-inspected={inspected === card.id || undefined}
      data-ready={(!isChoosing && ready.length > 0) || undefined}
      aria-label={description.join(', ')}
      onClick={() => onCardClick(card.id)}
      onPointerEnter={(event) => event.pointerType === 'mouse' && onCardHover(card.id)}
      onPointerLeave={() => onCardHover(null)}
      onFocus={() => onCardHover(card.id)}
      onBlur={() => onCardHover(null)}
    >
      {asLabel ? (
        <>
          <span className="equipment__name">{def.name}</span>
          <span className="equipment__copy">#{card.copy}</span>
        </>
      ) : (
        <CardFace id={card.def} copy={card.copy} speed={speed} cost={cost} />
      )}
      {badge && <span className="table-card__badge">{badge}</span>}
      {!isChoosing && ready.some(({ icon }) => icon) && (
        <span className="table-card__ready">{ready.map(({ icon, label }) => icon && <Icon key={label} name={icon} />)}</span>
      )}
    </button>
  );
}
