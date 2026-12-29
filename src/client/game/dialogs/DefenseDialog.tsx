import { RULES, type Command, type DecisionView, type Defense, type DefenseOptions } from '../../../engine';
import { CardFace } from '../../cards/CardFace';
import { copyName } from '../../cards/cardText';
import { Dialog } from '../../ui/Dialog';
import { plural } from '../names';
import { useTable } from '../TableContext';

interface DefenseDialogProps {
  decision: Extract<DecisionView, { kind: 'defense' }>;
  send: (command: Command) => void;
  onHide: () => void;
}

/** Asks the defending player how to respond, spelling out what each choice leads to. */
export function DefenseDialog({ decision, send, onHide }: DefenseDialogProps) {
  const { view, names } = useTable();
  const { attacker, hits, options } = decision;
  const me = view.players[view.viewer];
  const attackerName = `${names.possessive(attacker.owner)} ${copyName(attacker)}`;
  const nameOf = (id: string) => {
    const card = me?.field.find((other) => other.id === id);
    return card ? copyName(card) : 'Unknown card';
  };
  const hostOf = (id: string) => nameOf(me?.field.find((card) => card.id === id)?.host ?? '');
  const defend = (defense: Defense) => send({ type: 'defend', defense });

  const outcome = (blocker: DefenseOptions['blockers'][number]): string => {
    const name = nameOf(blocker.card);
    const held = me?.field.find(({ host }) => host === blocker.card);
    switch (blocker.outcome) {
      case 'ringsGained':
        return `${name} becomes tapped and ${names.subject(attacker.owner)} gains ${plural(blocker.ringsForAttacker, 'ring')}. No hit.`;
      case 'blockerDiscarded':
        return `${attackerName} is faster (${options.attackerSpeed} against ${blocker.speed}). ${name}${held ? ` and ${copyName(held)} are` : ' is'} discarded. No hit.`;
      case 'attackerDiscarded':
        return `${attackerName} is not faster (${options.attackerSpeed} against ${blocker.speed}). ${attackerName} is discarded. No hit.`;
    }
  };

  return (
    <Dialog
      title={`${names.subject(attacker.owner)} attacks you!`}
      size="wide"
      footer={
        <button type="button" className="button" onClick={onHide}>
          Look at the table
        </button>
      }
    >
      <div className="defense">
        <div className="defense__attacker">
          <div className="card-frame">
            <CardFace id={attacker.def} copy={attacker.copy} speed={options.attackerSpeed} />
          </div>
          <p>
            <b>
              {attackerName}, {options.attackerSpeed} Speed
            </b>
            {hits > 1 && <span className="defense__warning">Deals {hits} hits</span>}
            {options.unblockable && <span className="defense__warning">Cannot be blocked</span>}
          </p>
        </div>
        <ul className="defense__choices">
          {options.shields.map((id) => (
            <Choice key={id} title={`Negate with the Shield on ${hostOf(id)}`} onChoose={() => defend({ kind: 'negate', shield: id })}>
              The attack does nothing. The Shield is discarded.
            </Choice>
          ))}
          {options.blockers.map((blocker) => (
            <Choice
              key={blocker.card}
              title={`Block with ${blocker.tapped ? 'tapped' : 'untapped'} ${nameOf(blocker.card)}`}
              onChoose={() => defend({ kind: 'block', blocker: blocker.card })}
            >
              {outcome(blocker)}
            </Choice>
          ))}
          <Choice title={hits > 1 ? `Take ${hits} hits` : 'Take the hit'} isDangerous={options.lethal} onChoose={() => defend({ kind: 'takeHit' })}>
            {options.lethal
              ? `You reach ${RULES.lethalDamage} damage and are eliminated.`
              : `Your damage goes from ${me?.damage ?? 0} to ${options.damageAfterHit} of ${RULES.lethalDamage}. You reveal ${hits > 1 ? `${hits} emeralds` : 'an emerald'}.`}
          </Choice>
        </ul>
      </div>
    </Dialog>
  );
}

function Choice({ title, children, isDangerous = false, onChoose }: { title: string; children: string; isDangerous?: boolean; onChoose: () => void }) {
  return (
    <li>
      <button type="button" className="defense__choice" data-dangerous={isDangerous || undefined} onClick={onChoose}>
        <b>{title}</b>
        <span>{children}</span>
      </button>
    </li>
  );
}
