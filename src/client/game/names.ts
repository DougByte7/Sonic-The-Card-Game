import type { PlayerId } from '../../engine';

/** Refers to players from the point of view of the person reading. */
export interface Names {
  /** "You" or the nickname. */
  subject(id: PlayerId): string;
  /** "you" or the nickname. */
  object(id: PlayerId): string;
  /** "your" or "Bob's". */
  possessive(id: PlayerId): string;
  /** "You draw", "Bob draws". */
  does(id: PlayerId, verb: string, thirdPerson?: string): string;
  /** Only the verb: "draw" or "draws". */
  verb(id: PlayerId, verb: string, thirdPerson?: string): string;
}

export function createNames(viewer: PlayerId, nicknames: ReadonlyMap<PlayerId, string>): Names {
  const nickname = (id: PlayerId) => nicknames.get(id) ?? 'A player';
  const subject = (id: PlayerId) => (id === viewer ? 'You' : nickname(id));
  const conjugate = (id: PlayerId, verb: string, thirdPerson = `${verb}s`) => (id === viewer ? verb : thirdPerson);
  return {
    subject,
    object: (id) => (id === viewer ? 'you' : nickname(id)),
    possessive: (id) => (id === viewer ? 'your' : `${nickname(id)}'s`),
    does: (id, verb, thirdPerson) => `${subject(id)} ${conjugate(id, verb, thirdPerson)}`,
    verb: conjugate,
  };
}

export function listNames(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1) ?? ''}`;
}

export function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? '' : 's'}`;
}
