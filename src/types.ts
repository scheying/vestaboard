export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;

  /** Vestaboard Cloud API token. Set via `wrangler secret put VESTABOARD_KEY`. */
  VESTABOARD_KEY: string;
  /** Shared password for the PWA. Set via `wrangler secret put APP_PASSWORD`. */
  APP_PASSWORD?: string;

  TIMEZONE: string;
  WEATHER_LAT: string;
  WEATHER_LON: string;
  WEATHER_HOUR: string;
  BIRTHDAY_HOUR: string;

  /** "note" (3x15) or "flagship" (6x22). Decides geometry and glyph 62. */
  BOARD_MODEL: string;
  BOARD_ROWS: string;
  BOARD_COLS: string;
}

export interface Birthday {
  id: number;
  name: string;
  month: number;
  day: number;
  birth_year: number | null;
}

export interface Message {
  id: number;
  text: string;
  status: 'pending' | 'sent' | 'failed';
  error: string | null;
  created_at: string;
  sent_at: string | null;
}
