/**
 * Open-Meteo needs no API key and no account, which is why it's here rather
 * than OpenWeatherMap. https://open-meteo.com/en/docs
 */
import { fitLines, type Geometry } from './board';
import {
  BLUE,
  FILLED,
  GREEN,
  ORANGE,
  RED,
  VIOLET,
  WHITE,
  YELLOW,
} from './charcodes';
import { blankGrid, fillColumn, writeCentered, type Grid } from './grid';

interface Forecast {
  high: number;
  low: number;
  code: number;
  precipitation: number;
}

// Subset of WMO weather codes, collapsed to what fits on a split-flap board.
// Labels are capped at 13 characters — the widest text span left once the
// two colour stripes take a column each on a 15-wide Note.
interface Condition {
  codes: number[];
  label: string;
  color: number;
}

const CONDITIONS: Condition[] = [
  { codes: [0], label: 'CLEAR', color: YELLOW },
  { codes: [1, 2], label: 'PARTLY CLOUDY', color: WHITE },
  { codes: [3], label: 'OVERCAST', color: FILLED },
  { codes: [45, 48], label: 'FOG', color: WHITE },
  { codes: [51, 53, 55, 56, 57], label: 'DRIZZLE', color: BLUE },
  { codes: [61, 63, 65, 66, 67, 80, 81, 82], label: 'RAIN', color: BLUE },
  { codes: [71, 73, 75, 77, 85, 86], label: 'SNOW', color: WHITE },
  { codes: [95, 96, 99], label: 'THUNDERSTORM', color: VIOLET },
];

const UNKNOWN: Condition = {
  codes: [],
  label: 'UNSETTLED',
  color: FILLED,
};

function classify(code: number): Condition {
  return CONDITIONS.find((c) => c.codes.includes(code)) ?? UNKNOWN;
}

/**
 * Colour the day's high so the board reads at a glance from across the room —
 * blue for freezing through red for hot, without needing to parse the digits.
 */
function temperatureColor(high: number): number {
  if (high < 0) return BLUE;
  if (high < 10) return WHITE;
  if (high < 20) return GREEN;
  if (high < 28) return ORANGE;
  return RED;
}

export async function fetchForecast(
  lat: string,
  lon: string,
  timezone: string,
): Promise<Forecast> {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.searchParams.set('latitude', lat);
  url.searchParams.set('longitude', lon);
  url.searchParams.set(
    'daily',
    'temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max',
  );
  url.searchParams.set('timezone', timezone);
  url.searchParams.set('forecast_days', '1');

  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Open-Meteo responded ${res.status}`);

  const data = (await res.json()) as {
    daily: {
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      weather_code: number[];
      precipitation_probability_max: (number | null)[];
    };
  };

  return {
    high: Math.round(data.daily.temperature_2m_max[0]),
    low: Math.round(data.daily.temperature_2m_min[0]),
    code: data.daily.weather_code[0],
    precipitation: data.daily.precipitation_probability_max[0] ?? 0,
  };
}

/**
 * Lay the forecast out as a character grid:
 *
 *   ▌ PARTLY CLOUDY ▐   <- left stripe: condition, right stripe: temperature
 *   ▌   21C / 12C   ▐
 *   ▌   RAIN  40%   ▐
 *
 * The two stripes carry the meaning at a glance; the text fills in detail.
 * The rain line is omitted below 20% — "RAIN 0%" on a clear day is noise,
 * and an empty third row between the stripes reads as deliberate.
 */
const RAIN_THRESHOLD = 20;
export function forecastGrid(f: Forecast, geo: Geometry): Grid {
  const condition = classify(f.code);
  const grid = blankGrid(geo);

  const left = 0;
  const right = geo.cols - 1;
  fillColumn(grid, left, condition.color);
  fillColumn(grid, right, temperatureColor(f.high));

  // The full span between the stripes: 13 columns on a Note, which is exactly
  // what the longest label ("PARTLY CLOUDY") needs. Insetting by a further
  // column for breathing room would truncate it.
  const from = left + 1;
  const to = right - 1;

  writeCentered(grid, 0, condition.label, from, to);
  writeCentered(grid, 1, `${f.high}C / ${f.low}C`, from, to);
  if (f.precipitation >= RAIN_THRESHOLD) {
    writeCentered(grid, 2, `RAIN ${f.precipitation}%`, from, to);
  }

  return grid;
}

/** Plain-text rendering, kept for the message log and any non-grid path. */
export function formatForecast(f: Forecast, geo: Geometry): string {
  const lines = [classify(f.code).label, `${f.high}C / ${f.low}C`];
  if (f.precipitation >= RAIN_THRESHOLD) {
    lines.push(`RAIN ${f.precipitation}%`);
  }
  return fitLines(lines, geo);
}
