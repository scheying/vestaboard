/**
 * Vestaboard character codes. https://docs.vestaboard.com/docs/characterCodes
 * Mirrors public/charcodes.js, which does the reverse mapping for rendering.
 */

export const BLANK = 0;

export const RED = 63;
export const ORANGE = 64;
export const YELLOW = 65;
export const GREEN = 66;
export const BLUE = 67;
export const VIOLET = 68;
export const WHITE = 69;
export const BLACK = 70;
export const FILLED = 71;

/** Degree sign on the flagship, heart on the Note. */
export const GLYPH_62 = 62;

const PUNCTUATION: Record<string, number> = {
  '!': 37, '@': 38, '#': 39, $: 40, '(': 41, ')': 42, '-': 44,
  '+': 46, '&': 47, '=': 48, ';': 49, ':': 50, "'": 52, '"': 53,
  '%': 54, ',': 55, '.': 56, '/': 59, '?': 60,
};

/** Encode one character. Unsupported characters become blanks. */
export function encodeChar(char: string): number {
  const c = char.toUpperCase();
  if (c === ' ') return BLANK;

  const code = c.charCodeAt(0);
  if (code >= 65 && code <= 90) return code - 64; // A-Z -> 1-26
  if (code >= 49 && code <= 57) return code - 22; // 1-9 -> 27-35
  if (c === '0') return 36;

  return PUNCTUATION[c] ?? BLANK;
}

export const encodeText = (text: string): number[] =>
  [...text].map(encodeChar);
