import { useState } from 'react';
import { NICKNAME_MAX_LENGTH, ROOM_CODE_LENGTH } from '../../shared/protocol';
import { roomCodeFromUrl, type GameClient } from '../connection/gameClient';
import { recentSeats, savedNickname } from '../connection/seats';
import { Scenery } from './Scenery';

export function HomeScreen({ client, isResuming }: { client: GameClient; isResuming: boolean }) {
  const [invitedTo] = useState(roomCodeFromUrl);
  const [nickname, setNickname] = useState(savedNickname);
  const [code, setCode] = useState(invitedTo ?? '');
  const name = nickname.trim();
  const wantsToJoin = code !== '';
  const seats = recentSeats().filter((seat) => !invitedTo || seat.code === invitedTo);

  if (isResuming) {
    return (
      <Scenery>
        <p className="panel" role="status">
          Returning to your seat…
        </p>
      </Scenery>
    );
  }

  return (
    <Scenery>
      <form
        className="panel home"
        onSubmit={(event) => {
          event.preventDefault();
          if (wantsToJoin) client.joinRoom(code, name);
          else client.createRoom(name);
        }}
      >
        <label className="field">
          <span>Your nickname</span>
          <input
            value={nickname}
            maxLength={NICKNAME_MAX_LENGTH}
            autoComplete="nickname"
            autoFocus
            onChange={(event) => setNickname(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Room code (leave empty to create a new room)</span>
          <input
            className="home__code"
            value={code}
            maxLength={ROOM_CODE_LENGTH}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
          />
        </label>
        <button type="submit" className="button button--primary" disabled={!name || (wantsToJoin && code.length !== ROOM_CODE_LENGTH)}>
          {wantsToJoin ? 'Join room' : 'Create a new room'}
        </button>
        {!name && <p className="hint">Enter a nickname to continue.</p>}

        {seats.length > 0 && (
          <div className="home__seats">
            <h2>Come back to a room</h2>
            {seats.map((seat) => (
              <button key={seat.token} type="button" className="button" onClick={() => client.rejoin(seat)}>
                {seat.code} as {seat.nickname}
              </button>
            ))}
          </div>
        )}
      </form>
    </Scenery>
  );
}
