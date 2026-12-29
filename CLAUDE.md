# Sonic The Card Game

Fan-made, non-commercial card game for 2 to 4 players in the browser. Architecture, commands and how to add card images are in [README.md](README.md). The game rules are in [RULES.md](RULES.md).

## Ground rules

- **Rules and cards are final.** Do not invent, rebalance or add cards or mechanics unless the owner asks.
- **No third-party art.** Cards are drawn with HTML and CSS; images are optional and supplied by the owner.
- **Out of scope:** deck builder, accounts, matchmaking, rankings, chat, AI opponents, persistence.
- The interface is in English. It must work on desktop and phone landscape, and with the keyboard. Color is never the only indicator.

## Working on the code

- Use pnpm, not npm. Run `pnpm check` (types, lint, tests) before calling a change done. For interface changes, also play it in the browser: each tab is a separate player.
- Cards and emeralds are data. Never branch on a card's id or name; add a primitive to `src/engine/cards/schema.ts` and `src/engine/effects.ts` if the existing ones are not enough.
- The engine is pure and deterministic: no imports from outside `src/engine/`, no `Math.random`, no clock. Lint enforces this.
- What a player can do, and why not, belongs in `src/engine/options.ts`. The client shows it and commands are validated against it; do not add rules to the client.
- Hidden information must never reach a client. New state goes through `viewFor` (`view.ts`) and new events through `redactEvent` (`events.ts`).
- Every card and emerald has tests in `tests/engine/`, written with `scenario.ts`. A change to a rule needs one. The random full games also check invariants and leaks.

## Rules file

[RULES.md](RULES.md) is the rulebook for players. Whenever a rule changes, update it in the same change. Always write it in Brazilian Portuguese (pt-BR), even though the code, the interface and the other docs are in English.

## Decisions file

[DECISIONS.md](DECISIONS.md) holds only rulings that wait for the owner's answer.

1. When a rule is truly ambiguous, implement the simplest reading and add an entry: the interpretation in bold, then the cards or cases it affects, ending with an empty `R:`. Do not add entries for things the rules or the list below already settle.
2. The owner answers after `R:`. An empty `R:` means it is still open. Never fill it in yourself.
3. When asked to process the answers, change the code and tests where the answer differs. Check whether it also affects other cards.
4. Then delete the entry, and add the ruling to the list below if someone could plausibly read the rule another way.

## Settled rulings

Confirmed by the owner. Do not reinterpret them.

**Turn and costs**
- "This turn" is the current turn, whoever plays the card. Every Speed bonus ends with it, except Rage's, which lasts until the start of its player's next turn.
- Several Tails stack, but an Item never costs less than 1.
- The hero discount only accepts a hero from the hand, never from the field.
- The hero discount uses the discarded hero's printed cost, compared with the card's cost after reductions.
- Mulligans stop at a hand of 1 card.
- A hero that leaves the field and returns is a new hero, with its actions and attack available.

**Targets**
- Tap effects need an untapped hero, and untap effects a tapped one.
- "A hero" or "a card on the field" can belong to anyone, including the player.
- "Up to 2" needs at least 1 target.
- Moves without a target can always be played, even with no effect.
- Outside of battle, "current Speed" excludes bonuses that only apply while attacking or blocking.
- Swap can move an opponent's Equipment between that opponent's heroes. A used Extreme Gear stays used.

**Cards**
- Copy removes a Rage bonus for good: it does not come back when Copy ends.
- Dash turns the attack into 2 hits, each with its own damage and emerald.
- Spring Jump and Cloak together are both spent on the same attack. A negated attack also spends Spring Jump.
- A card taken from the deck by its type or color is revealed to everyone, whether or not the text says "search". Other cards looked at stay private: Chuck's go to the bottom in the same order.
- Whether to use a hero's "Play:" ability is chosen when paying for the hero, together with its targets.

**Emeralds**
- A Move played with the Green Emerald needs a legal target. Once the Move is chosen, its targets must be chosen.
- A player can back out of an emerald while choosing its target.
- The Blue Emerald with an empty deck eliminates nobody. The cards it reveals are shown to everyone.
- With a short deck, the Blue Emerald keeps as many cards as it can: the player cannot choose to keep fewer.
- When an attacker concedes, the remaining hits are cancelled, but the defender still decides on an emerald already revealed.

**Rooms**
- Leaving a room during a game counts as conceding.
- There is no time limit: the game waits for a disconnected player.
- A player who disconnects in the lobby keeps their seat for 30 seconds. If the host leaves, the next player becomes the host.
- After a game, any player can take the room back to the lobby.
