// Vestaboard character codes. https://docs.vestaboard.com/docs/characterCodes
// Codes are sparse — 43, 45, 51, 57, 58 and 61 are unassigned.

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const PUNCTUATION = {
  37: '!', 38: '@', 39: '#', 40: '$', 41: '(', 42: ')', 44: '-',
  46: '+', 47: '&', 48: '=', 49: ';', 50: ':', 52: "'", 53: '"',
  54: '%', 55: ',', 56: '.', 59: '/', 60: '?',
};

/** Colour chips render as a filled tile rather than a glyph. */
export const COLORS = {
  63: '#d0312d', // red
  64: '#e8792b', // orange
  65: '#e8c53c', // yellow
  66: '#3fa34d', // green
  67: '#2f6fd0', // blue
  68: '#8a4fbd', // violet
  69: '#f2f2f2', // white
  70: '#111111', // black
  71: '#6b7280', // filled
};

/**
 * Code 62 is the one model-dependent glyph: a degree sign on the flagship
 * board, a heart on the Note.
 */
export function glyph(code, model = 'note') {
  if (code === 0) return '';
  if (code >= 1 && code <= 26) return LETTERS[code - 1];
  if (code >= 27 && code <= 35) return String(code - 26); // 1-9
  if (code === 36) return '0';
  if (code === 62) return model === 'note' ? '♥' : '°';
  return PUNCTUATION[code] ?? '';
}

export const isColor = (code) => code >= 63 && code <= 71;
