import { EMERALDS, type EmeraldColor } from '../../engine';

/** A gem marked with the initial of its color, so that it can be told apart without seeing it. */
export function Emerald({ color, size = 'small' }: { color: EmeraldColor; size?: 'small' | 'large' }) {
  const { name, text } = EMERALDS[color];
  return (
    <span className={`emerald emerald--${color} emerald--${size}`} role="img" aria-label={name} title={`${name}: ${text}`}>
      {color.charAt(0).toUpperCase()}
    </span>
  );
}
