import type { ReactNode } from 'react';
import { RULES, type PlayerView } from '../../engine';
import { Emerald } from '../ui/Emerald';
import { Icon, type IconName } from '../ui/Icon';
import { useTable } from './TableContext';

/** Public numbers of a player: rings, damage, and the size of each pile. */
export function PlayerStats({ player }: { player: PlayerView }) {
  const { onOpenDiscard } = useTable();
  const { id } = player;
  return (
    <div className="stats">
      <span className="stats__damage" role="img" aria-label={`Damage ${player.damage} of ${RULES.lethalDamage}`} title="Master Emerald damage">
        {Array.from({ length: RULES.lethalDamage }, (_, index) => (
          <i key={index} data-filled={index < player.damage || undefined} />
        ))}
        <b>
          {player.damage}/{RULES.lethalDamage}
        </b>
      </span>
      <Stat icon="ring" label="Rings">
        {player.rings}/{RULES.maxRings}
      </Stat>
      <Stat icon="hand" label="Cards in hand" anchor={`hand-${id}`}>
        {player.handCount}
      </Stat>
      <Stat icon="deck" label="Cards in deck" anchor={`deck-${id}`}>
        {player.deckCount}
      </Stat>
      <button
        type="button"
        className="stat stat--button"
        data-anchor={`discard-${id}`}
        title="See the discard pile"
        aria-label={`Discard pile, ${player.discard.length} cards. Open`}
        onClick={() => onOpenDiscard(id)}
      >
        <Icon name="discard" />
        {player.discard.length}
      </button>
      <span className="stats__emeralds" data-anchor={`emeralds-${id}`}>
        <Stat icon="emerald" label="Emeralds left in the pile">
          {player.emeraldCount}
        </Stat>
        {player.emeraldDiscard.map((color) => (
          <Emerald key={color} color={color} />
        ))}
      </span>
      {player.nextAttackUnblockable && <span className="tag">Next attack unblockable</span>}
      {player.improvedDraws > 0 && (
        <span className="tag">Blue draw next turn{player.improvedDraws > 1 && ` ×${player.improvedDraws}`}</span>
      )}
      {player.pendingRings > 0 && <span className="tag">+{player.pendingRings} rings next turn</span>}
    </div>
  );
}

function Stat({ icon, label, anchor, children }: { icon: IconName; label: string; anchor?: string; children: ReactNode }) {
  return (
    <span className={`stat stat--${icon}`} title={label} data-anchor={anchor}>
      <Icon name={icon} />
      <span className="visually-hidden">{label}: </span>
      {children}
    </span>
  );
}
