# Sonic The Card Game

This is an unofficial, non-commercial fan-made card game for 2 to 4 players. Sonic the Hedgehog and
related characters are trademarks and property of SEGA. This project is not
affiliated with or endorsed by SEGA. The MIT License applies only to the
original source code, not to SEGA's intellectual property.

## How to play

The full rules are in [RULES.md](RULES.md), in Brazilian Portuguese.

## Run it

Requires Node.js 22.12 or newer and [pnpm](https://pnpm.io/installation).

```sh
pnpm install && pnpm start
```

Open <http://localhost:3000>, create a room, and share its link. To try it alone, open the link in several tabs: each tab is a separate player. Set `PORT` to use another port.

| Command | What it does |
|---|---|
| `pnpm dev` | Server and client with hot reload, at <http://localhost:5173> |
| `pnpm test` | Engine and server tests |
| `pnpm check` | Type check, lint and tests, in parallel |

## Architecture

```
src/
  engine/   Rules. Pure TypeScript that imports nothing from outside this folder.
  shared/   Messages between client and server, with their validation.
  server/   Rooms, seats and the authoritative game state, over WebSocket.
  client/   React interface.
tests/      Engine tests, random full games, event log texts, and server tests over real sockets.
```

**Engine.** `applyCommand(state, player, command)` returns a new state plus events, or an error for an illegal command. The state is plain JSON, and includes the state of the random generator, which is seeded in `createGame`.

- Cards (`engine/cards/`) and emeralds are data, assembled from the targets, effects and modifiers in `schema.ts`. No code refers to a particular card. A new card made of existing primitives is only data; a new primitive is one more case in `effects.ts`.
- Abilities wait on a stack of tasks. When one needs a choice, `state.decision` says what is needed and from whom, and the game continues once it is answered. This is what lets a White Emerald resolve a Green one that plays a Move with its own targets.
- `options.ts` lists what a player can do and why not otherwise. Commands are validated against the same options that the interface displays, so the two cannot disagree.
- Copies of a card are numbered within their owner's deck. The table and the log show the number, as in "Chuck #2".
- `viewFor` and `redactEvent` build what one player may see. Hands, decks and emerald piles are sent to other players only as counts.

**Server.** Clients send intents, which are validated with Zod and applied by the engine. Each player gets their own view after every change. A secret token kept in the browser lets a player take back their seat. Rooms live in memory and are lost when the server restarts.

**Client.** It has no rules of its own: it renders the view and its options. `useInteraction` gathers targets and payment before a command is sent, `useSpotlight` plays important events one by one, and `useTableMotion` animates cards between zones.

## Adding card images

Put the image in `src/client/public/` and set `image` in the card's definition, for example `image: '/cards/sonic.webp'`. Cards without an image show a placeholder.

## Rulings

Settled interpretations of ambiguous rules are in [CLAUDE.md](CLAUDE.md#settled-rulings). Open ones are in [DECISIONS.md](DECISIONS.md).
