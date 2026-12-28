const ENDPOINT = 'https://cloud.vestaboard.com/';

/**
 * The board drops messages sent more often than one per 15 seconds, so
 * anything that pushes in a loop must space its sends out.
 */
export const MIN_SEND_INTERVAL_MS = 15_000;

export class VestaboardError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Vestaboard's own error tag, e.g. "QuietHours". */
    readonly type?: string,
  ) {
    super(message);
    this.name = 'VestaboardError';
  }

  /** 423: the board is in its configured quiet hours and refuses writes. */
  get isQuietHours(): boolean {
    return this.status === 423 || this.type === 'QuietHours';
  }

  /**
   * Worth trying again later. Quiet hours end, rate limits expire and 5xx
   * is transient — but a 401 or a malformed body will fail identically
   * forever, so those must not be retried.
   */
  get isRetryable(): boolean {
    return this.isQuietHours || this.status === 429 || this.status >= 500;
  }
}

/**
 * Push plain text to the board. Vestaboard handles centring and the
 * character-code mapping itself, so we never build the 6x22 grid by hand.
 */
export async function sendText(token: string, text: string): Promise<void> {
  return send(token, { text });
}

/**
 * Push a raw character grid. Needed for anything using colour chips, since
 * those have no textual representation. The grid must match the board's
 * dimensions exactly or the API rejects it.
 */
export async function sendCharacters(
  token: string,
  characters: number[][],
): Promise<void> {
  return send(token, { characters });
}

async function send(token: string, payload: unknown): Promise<void> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'X-Vestaboard-Token': token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    // Without this the Worker can hang until the platform kills it.
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    // Errors come back as {"status","message","type"} — pull the readable
    // parts out so callers don't have to re-parse the raw body.
    let message = body.slice(0, 200);
    let type: string | undefined;
    try {
      const parsed = JSON.parse(body) as { message?: string; type?: string };
      if (parsed.message) message = parsed.message;
      type = parsed.type;
    } catch {
      // Non-JSON body; the raw text is the best we have.
    }
    throw new VestaboardError(message, res.status, type);
  }
}

/**
 * Read what the board is showing right now. Returns the raw character-code
 * grid; the client maps codes to glyphs. Requires a token with Read
 * permission — a read-only failure surfaces as 401/403.
 */
export async function readCurrent(token: string): Promise<number[][]> {
  const res = await fetch(ENDPOINT, {
    method: 'GET',
    headers: { 'X-Vestaboard-Token': token },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new VestaboardError(body.slice(0, 200) || 'Read failed', res.status);
  }

  const data = (await res.json()) as {
    currentMessage?: { layout?: string | number[][] };
  };

  const layout = data.currentMessage?.layout;
  if (!layout) throw new VestaboardError('No current message returned', 502);

  // The API has returned `layout` both as a nested array and as a
  // JSON-encoded string depending on version, so accept either.
  const grid: unknown =
    typeof layout === 'string' ? JSON.parse(layout) : layout;

  if (!Array.isArray(grid) || !Array.isArray(grid[0])) {
    throw new VestaboardError('Unexpected layout shape', 502);
  }
  return grid as number[][];
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
