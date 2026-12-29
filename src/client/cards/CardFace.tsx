import { cardActions, cardDef, type DefId } from '../../engine';
import { COLOR_SYMBOLS, typeLine } from './cardText';

interface CardFaceProps {
  id: DefId;
  /** Copy number, to tell apart copies of the same card. */
  copy?: number | undefined;
  /** Current speed, if it can differ from the printed one. */
  speed?: number | undefined;
  /** Current cost, if it can differ from the printed one. */
  cost?: number | undefined;
}

/** A card drawn with HTML. It fills its container and shows its text only when there is room. */
export function CardFace({ id, copy, speed, cost }: CardFaceProps) {
  const def = cardDef(id);
  const printedSpeed = def.type === 'hero' ? def.speed : undefined;
  const shownSpeed = speed ?? printedSpeed;
  const shownCost = cost ?? def.cost;

  return (
    <div className={`card card--${def.color}`}>
      <div className="card__header">
        <span className="card__cost" data-changed={shownCost !== def.cost || undefined}>
          {shownCost}
        </span>
        <span className="card__name">{def.name}</span>
      </div>
      <div className="card__art">
        {def.image ? <img src={def.image} alt="" /> : <span className="card__monogram">{def.name.charAt(0)}</span>}
        {copy !== undefined && <span className="card__copy">#{copy}</span>}
        <span className="card__symbol">{COLOR_SYMBOLS[def.color]}</span>
      </div>
      <div className="card__type">{def.type === 'hero' ? def.archetype : typeLine(def)}</div>
      <div className="card__text">
        {def.text && <p>{def.text}</p>}
        {cardActions(def).map((action) => (
          <p key={action.id}>
            <b>
              {action.name}
              {action.cost > 0 && ` (${action.cost})`}:
            </b>{' '}
            {action.text}
          </p>
        ))}
      </div>
      {def.type === 'hero' && (
        <div className="card__stats">
          <span className="card__speed" data-changed={shownSpeed !== printedSpeed || undefined}>
            {shownSpeed}
            <small> speed</small>
          </span>
          <span className="card__drops">
            {def.drops}
            <small> drops</small>
          </span>
        </div>
      )}
    </div>
  );
}
