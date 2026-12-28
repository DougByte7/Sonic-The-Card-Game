const PATHS = {
  ring: <circle cx="12" cy="12" r="7.5" strokeWidth="4.5" />,
  hand: <path d="M5 8l5-2 3 12-5 2zM12 5.5l5 .5-1 12-2.2-.2M18.5 8l2.5 1.5-4 9" />,
  deck: <path d="M6 4h10v14H6zM9 21h10V7" />,
  discard: <path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" />,
  emerald: <path d="M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11" />,
  attack: <path d="M4 20l4-4M6 14l4 4M9 15L20 4M20 4h-4M20 4v4" />,
  ability: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  tapped: <path d="M19 12a7 7 0 1 1-2.5-5.4M17 3v4h-4" />,
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      {PATHS[name]}
    </svg>
  );
}
