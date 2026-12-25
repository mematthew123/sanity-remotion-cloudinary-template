import {createHmac, timingSafeEqual} from 'node:crypto';

// Stateless double-opt-in: HMAC-signed `{email, exp}` tokens, so there's no database of pending signups.

// The NEWSLETTER_SEND_SECRET fallback can also trigger audience sends — set NEWSLETTER_TOKEN_SECRET separately.
export const SUBSCRIBE_TOKEN_SECRET =
  process.env.NEWSLETTER_TOKEN_SECRET || process.env.NEWSLETTER_SEND_SECRET;

const TTL_MS = 1000 * 60 * 60 * 24;

function sign(payload: string, secret: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createSubscribeToken(email: string, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({email, exp: Date.now() + TTL_MS}),
    'utf8',
  ).toString('base64url');
  return `${payload}.${sign(payload, secret)}`;
}

export function verifySubscribeToken(token: string, secret: string): string | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;

  const expected = sign(payload, secret);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const {email, exp} = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as {email?: string; exp?: number};
    if (!email || !exp || Date.now() > exp) return null;
    return email;
  } catch {
    return null;
  }
}
