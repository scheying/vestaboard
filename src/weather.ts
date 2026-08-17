/**
 * Open-Meteo needs no API key and no account, which is why it's here rather
 * than OpenWeatherMap. https://open-meteo.com/en/docs
 */
import { fitLines, type Geometry } from './board';

interface Forecast {
  high: number;
  low: number;
  code: number;
  precipitation: number;
}

// Subset of WMO weather codes, collapsed to what fits on a split-flap board.
const CONDITIONS: Array<[number[], string]> = [
  [[0], 'CLEAR'],
  [[1, 2], 'PARTLY CLOUDY'],
  [[3], 'OVERCAST'],
  [[45, 48], 'FOG'],
  [[51, 53, 55, 56, 57], 'DRIZZLE'],
  [[61, 63, 65, 66, 67, 80, 81, 82], 'RAIN'],
  [[71, 73, 75, 77, 85, 86], 'SNOW'],
  [[95, 96, 99], 'THUNDERSTORM'],
];

function describe(code: number): string {
  for (const [codes, label] of CONDITIONS) {
    if (codes.includes(code)) return label;
  }
  return 'UNSETTLED';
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

export function formatForecast(f: Forecast, geo: Geometry): string {
  // Kept short deliberately: a Note is only 15 columns wide, so
  // "HIGH 21C  LOW 12C" would be clipped mid-word.
  const lines = [describe(f.code), `${f.high}C / ${f.low}C`];
  if (f.precipitation >= 30) lines.push(`RAIN ${f.precipitation}%`);
  return fitLines(lines, geo);
}
