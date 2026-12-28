/**
 * Cron Triggers fire on UTC only. Rather than hard-code a UTC offset (which
 * silently breaks twice a year when Germany switches to CEST), the Worker runs
 * hourly and resolves the real local time here.
 */
export interface LocalTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  /** YYYY-MM-DD in the target zone. Used as the idempotency slot key. */
  date: string;
}

export function localTime(timezone: string, at: Date = new Date()): LocalTime {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);

  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? '0');

  const year = get('year');
  const month = get('month');
  const day = get('day');

  return {
    year,
    month,
    day,
    hour: get('hour'),
    date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}
