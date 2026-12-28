/**
 * Remembers the seats this browser holds. The current one lives in sessionStorage, so every tab
 * can be a different player; recent ones are also kept in localStorage, so that a player who
 * closed the tab can still come back.
 */
export interface Seat {
  code: string;
  token: string;
  nickname: string;
}

interface StoredSeat extends Seat {
  savedAt: number;
}

const CURRENT_KEY = 'stcg:seat';
const RECENT_KEY = 'stcg:recent-seats';
const NICKNAME_KEY = 'stcg:nickname';
const RECENT_LIMIT = 4;
const RECENT_MAX_AGE_MS = 6 * 60 * 60_000;

function read(storage: Storage, key: string): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

export function currentSeat(): Seat | null {
  return read(sessionStorage, CURRENT_KEY) as Seat | null;
}

export function recentSeats(): Seat[] {
  const oldest = Date.now() - RECENT_MAX_AGE_MS;
  return ((read(localStorage, RECENT_KEY) as StoredSeat[] | null) ?? []).filter((seat) => seat.savedAt > oldest);
}

export function saveSeat(seat: Seat): void {
  sessionStorage.setItem(CURRENT_KEY, JSON.stringify(seat));
  const others = recentSeats().filter(({ token }) => token !== seat.token);
  localStorage.setItem(RECENT_KEY, JSON.stringify([{ ...seat, savedAt: Date.now() }, ...others].slice(0, RECENT_LIMIT)));
}

/** Detaches this tab from its seat, which stays available to come back to. */
export function clearCurrentSeat(): void {
  sessionStorage.removeItem(CURRENT_KEY);
}

export function forgetSeat(token: string): void {
  clearCurrentSeat();
  localStorage.setItem(RECENT_KEY, JSON.stringify(recentSeats().filter((seat) => seat.token !== token)));
}

export function savedNickname(): string {
  return localStorage.getItem(NICKNAME_KEY) ?? '';
}

export function saveNickname(nickname: string): void {
  localStorage.setItem(NICKNAME_KEY, nickname);
}
