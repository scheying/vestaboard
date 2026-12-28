import type { Birthday, Env } from './types';
import { fitLines, geometryOf } from './board';
import { localTime } from './time';
import { fetchForecast, forecastGrid, formatForecast } from './weather';
import {
  MIN_SEND_INTERVAL_MS,
  sendCharacters,
  sendText,
  sleep,
  VestaboardError,
} from './vestaboard';

interface Job {
  kind: string;
  slot: string;
  /** Human-readable form, recorded in push_log regardless of how it's sent. */
  text: string;
  /** When present, sent as a character grid so colour chips survive. */
  layout?: number[][];
}

/**
 * Reserve a (kind, slot) pair before pushing. Cron delivery is at-least-once,
 * so without this a retried invocation would push the same message twice.
 * The UNIQUE constraint does the work; `changes === 0` means someone already
 * claimed this slot.
 */
async function claimSlot(env: Env, job: Job): Promise<boolean> {
  const result = await env.DB.prepare(
    'INSERT OR IGNORE INTO push_log (kind, slot, text) VALUES (?, ?, ?)',
  )
    .bind(job.kind, job.slot, job.text)
    .run();
  return result.meta.changes > 0;
}

async function releaseSlot(env: Env, job: Job): Promise<void> {
  await env.DB.prepare('DELETE FROM push_log WHERE kind = ? AND slot = ?')
    .bind(job.kind, job.slot)
    .run();
}

/**
 * Cheap pre-check so we don't fetch a forecast every hour for a day that has
 * already been pushed. claimSlot() remains the authoritative guard.
 */
async function alreadyPushed(
  env: Env,
  kind: string,
  slot: string,
): Promise<boolean> {
  const row = await env.DB.prepare(
    'SELECT 1 FROM push_log WHERE kind = ? AND slot = ?',
  )
    .bind(kind, slot)
    .first();
  return row !== null;
}

async function weatherJob(env: Env, date: string): Promise<Job> {
  const forecast = await fetchForecast(
    env.WEATHER_LAT,
    env.WEATHER_LON,
    env.TIMEZONE,
  );
  const geo = geometryOf(env);
  return {
    kind: 'weather',
    slot: date,
    text: formatForecast(forecast, geo),
    layout: forecastGrid(forecast, geo),
  };
}

async function birthdayJob(
  env: Env,
  now: { month: number; day: number; year: number; date: string },
): Promise<Job | null> {
  const { results } = await env.DB.prepare(
    'SELECT id, name, month, day, birth_year FROM birthdays WHERE month = ? AND day = ?',
  )
    .bind(now.month, now.day)
    .all<Birthday>();

  if (!results.length) return null;

  const lines = results.map((b) => {
    const age = b.birth_year ? ` (${now.year - b.birth_year})` : '';
    return `${b.name.toUpperCase()}${age}`;
  });

  return {
    kind: 'birthday',
    slot: now.date,
    // On a 3-row Note this leaves room for two names; extra names are
    // dropped rather than silently clipped by the board.
    text: fitLines(['HAPPY BIRTHDAY', ...lines], geometryOf(env)),
  };
}

/**
 * Runs every hour. Decides which jobs are due in local time and pushes them,
 * spacing sends out because the board drops anything faster than one per 15s.
 */
export async function runScheduled(env: Env): Promise<void> {
  const now = localTime(env.TIMEZONE);
  const jobs: Job[] = [];

  // Note `>=` rather than `===`. A job that fails at its scheduled hour —
  // quiet hours being the common case — is retried on every subsequent hour
  // that day until it lands. With `===` a single 423 lost the whole day.
  const weatherDue =
    now.hour >= Number(env.WEATHER_HOUR) &&
    !(await alreadyPushed(env, 'weather', now.date));

  if (weatherDue) {
    try {
      jobs.push(await weatherJob(env, now.date));
    } catch (err) {
      console.error('weather lookup failed', err);
    }
  }

  const birthdayDue =
    now.hour >= Number(env.BIRTHDAY_HOUR) &&
    !(await alreadyPushed(env, 'birthday', now.date));

  if (birthdayDue) {
    const job = await birthdayJob(env, now);
    if (job) jobs.push(job);
  }

  for (const [i, job] of jobs.entries()) {
    if (!(await claimSlot(env, job))) {
      console.log(`${job.kind} for ${job.slot} already pushed, skipping`);
      continue;
    }

    if (i > 0) await sleep(MIN_SEND_INTERVAL_MS);

    try {
      if (job.layout) {
        await sendCharacters(env.VESTABOARD_KEY, job.layout);
      } else {
        await sendText(env.VESTABOARD_KEY, job.text);
      }
      console.log(`pushed ${job.kind} for ${job.slot}`);
    } catch (err) {
      const retryable = !(err instanceof VestaboardError) || err.isRetryable;
      if (retryable) {
        // Hand the slot back so the next hourly run picks it up again.
        await releaseSlot(env, job);
        console.warn(`will retry ${job.kind} for ${job.slot}:`, err);
      } else {
        // A bad token or malformed payload fails identically forever. Keep
        // the slot claimed so we don't retry uselessly every hour.
        console.error(`giving up on ${job.kind} for ${job.slot}:`, err);
      }
    }
  }
}
