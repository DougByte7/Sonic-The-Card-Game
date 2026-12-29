import {
  cardActions,
  cardDef,
  type ActionDef,
  type ActionOption,
  type CardId,
  type CardRef,
  type Command,
  type FieldCardView,
  type GameView,
  type PlayOption,
  type RuleIssue,
} from '../../engine';
import { CardFace } from '../cards/CardFace';
import { cardName, COLOR_SYMBOLS, copyName, typeLine } from '../cards/cardText';
import { plural } from './names';
import { useTable } from './TableContext';

interface InspectorProps {
  card: CardId | null;
  send: (command: Command) => void;
  onPlay: (option: PlayOption) => void;
  onAction: (option: ActionOption) => void;
}

/** Details of the chosen card, everything its owner can do with it, and why not. */
export function Inspector({ card: id, send, onPlay, onAction }: InspectorProps) {
  const { view, names } = useTable();
  const card = id ? findCard(view, id) : null;

  if (!card) {
    return (
      <section className="inspector" aria-label="Card details">
        <p className="hint">Select a card to read it and see what it can do. Cards you can use now are raised and outlined.</p>
      </section>
    );
  }

  const def = cardDef(card.def);
  const onField = Object.values(view.players)
    .flatMap(({ field }) => field)
    .find((other) => other.id === card.id);
  const equipment = view.players[card.owner]?.field.find(({ host }) => host === card.id);
  const playOption = view.options.plays.find((option) => option.card === card.id);
  const tapOption = view.options.taps.find((option) => option.card === card.id);
  const attackOption = view.options.attacks.find((option) => option.card === card.id);

  return (
    <section className="inspector" aria-label="Card details">
      <h2>
        {cardName(card.def)} #{card.copy}
      </h2>
      <p className="inspector__type">
        {COLOR_SYMBOLS[def.color]} {typeLine(def)} · Cost {def.cost}
        {def.type === 'hero' && ` · Drops ${def.drops}`}
        {def.type === 'hero' && !onField && ` · Speed ${def.speed}`}
      </p>
      {onField && def.type === 'hero' && <HeroStatus hero={onField} printedSpeed={def.speed} />}

      {playOption && (
        <Usable label={`Play for ${playOption.cost}`} blocked={playOption.blocked} isPrimary onUse={() => onPlay(playOption)} />
      )}

      {attackOption && attackOption.blocked && <Usable label="Attack" blocked={attackOption.blocked} />}
      {attackOption &&
        !attackOption.blocked &&
        attackOption.defenders.map((defender) => (
          <Usable
            key={defender}
            label={`Attack ${names.object(defender)}`}
            blocked={null}
            isPrimary
            onUse={() => send({ type: 'attack', attacker: card.id, defender })}
          />
        ))}

      {tapOption && (
        <Usable
          label={`Tap for ${plural(tapOption.rings, 'ring')}`}
          blocked={tapOption.blocked}
          onUse={() => send({ type: 'tapForRings', card: card.id })}
        />
      )}

      {def.text && <p>{def.text}</p>}
      <Abilities card={card} actions={cardActions(def)} onAction={onAction} />
      {equipment && (
        <div className="inspector__equipment">
          <h3>Holding {copyName(equipment)}</h3>
          <p>{cardDef(equipment.def).text}</p>
          <Abilities card={equipment} actions={cardActions(cardDef(equipment.def))} onAction={onAction} />
        </div>
      )}
      <div className="card-frame inspector__card">
        <CardFace id={card.def} copy={card.copy} speed={onField?.speed} cost={playOption?.cost} />
      </div>
    </section>
  );
}

function HeroStatus({ hero, printedSpeed }: { hero: FieldCardView; printedSpeed: number }) {
  const notes = [
    hero.tapped ? 'Tapped' : 'Untapped',
    hero.staysTapped && 'Stays tapped the next time it would untap',
    hero.extraHits > 0 && `Deals ${hero.extraHits + 1} hits`,
    hero.nextAttackUnblockable && 'Next attack cannot be blocked',
  ].filter(Boolean);
  return (
    <p className="inspector__status">
      <b>{hero.speed} Speed</b>
      {hero.speed !== printedSpeed && ` (printed ${printedSpeed})`} · {notes.join(' · ')}
    </p>
  );
}

function Abilities({ card, actions, onAction }: { card: CardRef; actions: readonly ActionDef[]; onAction: InspectorProps['onAction'] }) {
  const { view } = useTable();
  return actions.map((action) => {
    const name = `${action.name}${action.cost > 0 ? ` (${action.cost})` : ''}`;
    const option = view.options.actions.find((other) => other.card === card.id && other.action === action.id);
    if (!option) {
      return (
        <p key={action.id}>
          <b>{name}:</b> {action.text}
        </p>
      );
    }
    return <Usable key={action.id} label={name} text={action.text} blocked={option.blocked} onUse={() => onAction(option)} />;
  });
}

interface UsableProps {
  label: string;
  text?: string;
  blocked: RuleIssue | null;
  isPrimary?: boolean;
  onUse?: () => void;
}

/** A button that, when it is unavailable, says why. */
function Usable({ label, text, blocked, isPrimary = false, onUse }: UsableProps) {
  return (
    <div className="usable">
      <button type="button" className={`button ${isPrimary ? 'button--primary' : ''}`} disabled={blocked !== null} onClick={onUse}>
        {label}
      </button>
      {text && <span>{text}</span>}
      {blocked && <span className="usable__reason">{blocked.message}</span>}
    </div>
  );
}

function findCard(view: GameView, id: CardId): CardRef | null {
  const zones = [view.hand, ...Object.values(view.players).flatMap(({ field, discard }) => [field, discard])];
  return zones.flat().find((card) => card.id === id) ?? null;
}
