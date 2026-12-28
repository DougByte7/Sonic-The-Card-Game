import { useState } from 'react';
import { DECK_IDS, RULES, type DeckId, type PlayerId } from '../../engine';
import type { RoomView } from '../../shared/protocol';
import { COLOR_NAMES, COLOR_SYMBOLS } from '../cards/cardText';
import type { GameClient } from '../connection/gameClient';
import { DeckPreview, deckHeroes } from './DeckPreview';
import { InviteLink } from './InviteLink';
import { Scenery } from './Scenery';

interface LobbyScreenProps {
  client: GameClient;
  room: RoomView;
  playerId: PlayerId;
}

export function LobbyScreen({ client, room, playerId }: LobbyScreenProps) {
  const [previewed, setPreviewed] = useState<DeckId | null>(null);
  const me = room.members.find(({ id }) => id === playerId);
  const isHost = room.hostId === playerId;
  const startProblem = whyNotStart(room);

  return (
    <Scenery>
      <div className="lobby">
        <section className="panel lobby__players" aria-labelledby="players-title">
          <InviteLink code={room.code} />
          <h2 id="players-title">
            Players ({room.members.length}/{RULES.maxPlayers})
          </h2>
          <ul>
            {room.members.map(({ id, nickname, deck, connected }) => (
              <li key={id}>
                <b>{nickname}</b>
                {id === playerId && ' (you)'}
                {id === room.hostId && <span className="tag">Host</span>}
                <span className="lobby__status">
                  {!connected ? 'Disconnected' : deck ? `${COLOR_SYMBOLS[deck]} ${COLOR_NAMES[deck]} deck` : 'Choosing a deck…'}
                </span>
              </li>
            ))}
          </ul>
          {isHost ? (
            <button type="button" className="button button--primary" disabled={startProblem !== null} onClick={() => client.send({ type: 'startGame' })}>
              Start game
            </button>
          ) : (
            <p className="hint">The host starts the game.</p>
          )}
          {startProblem && <p className="hint">{startProblem}</p>}
          <button type="button" className="button button--quiet" onClick={() => client.send({ type: 'leaveRoom' })}>
            Leave room
          </button>
        </section>

        <section className="panel" aria-labelledby="decks-title">
          <h2 id="decks-title">Choose your deck</h2>
          <div className="lobby__decks">
            {DECK_IDS.map((deck) => (
              <div key={deck} className={`deck deck--${deck}`} data-chosen={me?.deck === deck || undefined}>
                <button type="button" className="deck__choose" aria-pressed={me?.deck === deck} onClick={() => client.send({ type: 'chooseDeck', deck })}>
                  <span className="deck__name">
                    {COLOR_SYMBOLS[deck]} {COLOR_NAMES[deck]}
                  </span>
                  <span className="deck__heroes">{deckHeroes(deck).join(', ')}</span>
                  <span className="deck__state">{me?.deck === deck ? '✓ Your deck' : 'Choose'}</span>
                </button>
                <button type="button" className="button button--quiet" onClick={() => setPreviewed(deck)}>
                  See {COLOR_NAMES[deck].toLowerCase()} cards
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
      {previewed && <DeckPreview deck={previewed} onClose={() => setPreviewed(null)} />}
    </Scenery>
  );
}

function whyNotStart({ members }: RoomView): string | null {
  if (members.length < RULES.minPlayers) return 'Waiting for at least one more player.';
  const offline = members.find(({ connected }) => !connected);
  if (offline) return `Waiting for ${offline.nickname} to reconnect.`;
  const undecided = members.filter(({ deck }) => !deck).map(({ nickname }) => nickname);
  return undecided.length > 0 ? `Waiting for ${undecided.join(', ')} to choose a deck.` : null;
}
