import type { Birthday, Env, Message } from './types';
import { checkPassword, isAuthorized, issueCookie } from './auth';
import { fetchForecast, forecastGrid, formatForecast } from './weather';
import { readCurrent, sendText, VestaboardError } from './vestaboard';
import { geometryOf } from './board';

const json = (data: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(data), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });

export async function handleApi(
  request: Request,
  env: Env,
): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '');

  // Fail closed. Without a password set, the board would be writable by
  // anyone who finds the URL.
  if (!env.APP_PASSWORD) {
    return json(
      { error: 'APP_PASSWORD is not set. Run: wrangler secret put APP_PASSWORD' },
      { status: 503 },
    );
  }

  if (path === '/login' && request.method === 'POST') {
    const { password } = (await request.json().catch(() => ({}))) as {
      password?: string;
    };
    if (!password || !checkPassword(env, password)) {
      return json({ error: 'Wrong password' }, { status: 401 });
    }
    return json(
      { ok: true },
      { headers: { 'Set-Cookie': await issueCookie(env.APP_PASSWORD) } },
    );
  }

  if (!(await isAuthorized(request, env))) {
    return json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (path === '/state' && request.method === 'GET') {
    const [birthdays, messages] = await Promise.all([
      env.DB.prepare(
        'SELECT id, name, month, day, birth_year FROM birthdays ORDER BY month, day',
      ).all<Birthday>(),
      env.DB.prepare(
        'SELECT id, text, status, error, created_at, sent_at FROM messages ORDER BY id DESC LIMIT 20',
      ).all<Message>(),
    ]);
    return json({ birthdays: birthdays.results, messages: messages.results });
  }

  if (path === '/messages' && request.method === 'POST') {
    const { text } = (await request.json().catch(() => ({}))) as {
      text?: string;
    };
    if (!text?.trim()) return json({ error: 'Message is empty' }, { status: 400 });

    const inserted = await env.DB.prepare(
      'INSERT INTO messages (text) VALUES (?) RETURNING id',
    )
      .bind(text)
      .first<{ id: number }>();

    try {
      await sendText(env.VESTABOARD_KEY, text);
      await env.DB.prepare(
        "UPDATE messages SET status = 'sent', sent_at = datetime('now') WHERE id = ?",
      )
        .bind(inserted!.id)
        .run();
      return json({ ok: true });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      await env.DB.prepare(
        "UPDATE messages SET status = 'failed', error = ? WHERE id = ?",
      )
        .bind(detail, inserted!.id)
        .run();

      // 423 (quiet hours) and 429 (one message per 15s) are board-side
      // states rather than app faults, so say which so it isn't mistaken
      // for a bug here.
      if (err instanceof VestaboardError) {
        const hint = err.isQuietHours
          ? 'Quiet hours are set on the board — change them in the Vestaboard app.'
          : err.status === 429
            ? 'The board accepts one message every 15 seconds.'
            : undefined;
        return json(
          { error: detail, hint },
          { status: err.status },
        );
      }
      return json({ error: detail }, { status: 502 });
    }
  }

  if (path === '/birthdays' && request.method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Partial<Birthday>;
    const { name, month, day, birth_year } = body;

    if (!name?.trim()) return json({ error: 'Name is required' }, { status: 400 });
    if (!month || month < 1 || month > 12)
      return json({ error: 'Month must be 1-12' }, { status: 400 });
    if (!day || day < 1 || day > 31)
      return json({ error: 'Day must be 1-31' }, { status: 400 });

    await env.DB.prepare(
      'INSERT INTO birthdays (name, month, day, birth_year) VALUES (?, ?, ?, ?)',
    )
      .bind(name.trim(), month, day, birth_year ?? null)
      .run();
    return json({ ok: true }, { status: 201 });
  }

  const birthdayId = path.match(/^\/birthdays\/(\d+)$/);
  if (birthdayId && request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM birthdays WHERE id = ?')
      .bind(Number(birthdayId[1]))
      .run();
    return json({ ok: true });
  }

  // What the board is showing right now, as raw character codes. The client
  // maps them to glyphs so the mapping lives in one place.
  if (path === '/current' && request.method === 'GET') {
    try {
      const layout = await readCurrent(env.VESTABOARD_KEY);
      return json({
        layout,
        model: env.BOARD_MODEL,
        rows: layout.length,
        cols: layout[0]?.length ?? 0,
      });
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      const status = err instanceof VestaboardError ? err.status : 502;
      const hint =
        status === 401 || status === 403
          ? 'The token may not have Read permission.'
          : undefined;
      return json({ error: detail, hint }, { status });
    }
  }

  if (path === '/geometry' && request.method === 'GET') {
    const geo = geometryOf(env);
    return json({ ...geo, model: env.BOARD_MODEL, capacity: geo.rows * geo.cols });
  }

  // Today's forecast as the exact grid the scheduler would push, without
  // touching the board — so the colours can be checked before 7am.
  if (path === '/preview/weather' && request.method === 'GET') {
    const forecast = await fetchForecast(
      env.WEATHER_LAT,
      env.WEATHER_LON,
      env.TIMEZONE,
    );
    const geo = geometryOf(env);
    return json({
      layout: forecastGrid(forecast, geo),
      text: formatForecast(forecast, geo),
      model: env.BOARD_MODEL,
    });
  }

  return json({ error: 'Not found' }, { status: 404 });
}
