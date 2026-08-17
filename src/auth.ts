import type { Env } from './types';

const COOKIE = 'vb_session';
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * A shared password gated by an HMAC-signed cookie. This is deliberately
 * minimal: the app is on a public URL and anything that can reach /api can
 * write to the board, so it needs *some* gate. Swap for Cloudflare Access
 * later and this whole file goes away.
 */
async function key(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function sign(secret: string, payload: string): Promise<string> {
  const sig = await crypto.subtle.sign(
    'HMAC',
    await key(secret),
    new TextEncoder().encode(payload),
  );
  return btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function issueCookie(secret: string): Promise<string> {
  const expiry = String(Date.now() + TTL_MS);
  const token = `${expiry}.${await sign(secret, expiry)}`;
  return `${COOKIE}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${TTL_MS / 1000}`;
}

export async function isAuthorized(
  request: Request,
  env: Env,
): Promise<boolean> {
  if (!env.APP_PASSWORD) return false;

  const cookie = request.headers.get('Cookie') ?? '';
  const match = cookie.match(new RegExp(`${COOKIE}=([^;]+)`));
  if (!match) return false;

  const [expiry, signature] = match[1].split('.');
  if (!expiry || !signature) return false;
  if (Number(expiry) < Date.now()) return false;

  return constantTimeEqual(signature, await sign(env.APP_PASSWORD, expiry));
}

export function checkPassword(env: Env, supplied: string): boolean {
  return !!env.APP_PASSWORD && constantTimeEqual(supplied, env.APP_PASSWORD);
}
