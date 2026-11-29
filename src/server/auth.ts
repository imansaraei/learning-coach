// Server-side helpers shared by the Cloudflare Pages Functions in functions/api.
// Not imported by the browser app.

export interface KVNamespace {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  USERS_KV?: KVNamespace;
  /** Set with `wrangler pages secret put ADMIN_PASSWORD`. Never in code. */
  ADMIN_PASSWORD?: string;
}

export interface Session {
  role: 'user' | 'admin';
  username?: string;
}

export const USER_SESSION_TTL = 60 * 60 * 24 * 30; // 30 days
export const ADMIN_SESSION_TTL = 60 * 60 * 12; // 12 hours

const sessionKey = (token: string) => `session:${token}`;
export const geminiKeyFor = (username: string) => `gemini_key:${username.toLowerCase()}`;

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function bearerToken(request: Request): string | null {
  const match = request.headers.get('Authorization')?.match(/^Bearer\s+([a-f0-9]{64})$/i);
  return match ? match[1] : null;
}

export async function createSession(kv: KVNamespace, session: Session, ttl: number): Promise<string> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  await kv.put(sessionKey(token), JSON.stringify(session), { expirationTtl: ttl });
  return token;
}

export async function readSession(env: Env, request: Request): Promise<Session | null> {
  const token = bearerToken(request);
  if (!token || !env.USERS_KV) return null;
  const raw = await env.USERS_KV.get(sessionKey(token));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

export async function deleteSession(env: Env, request: Request): Promise<void> {
  const token = bearerToken(request);
  if (token && env.USERS_KV) await env.USERS_KV.delete(sessionKey(token));
}

export async function isAdmin(env: Env, request: Request): Promise<boolean> {
  return (await readSession(env, request))?.role === 'admin';
}

/** Compares two secrets without leaking where they differ through timing. */
export async function secretsMatch(a: string, b: string): Promise<boolean> {
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/**
 * The Gemini key for this request: the reader's own key from Settings first,
 * then the key the admin set for the signed-in user. Undefined when neither exists.
 */
export async function resolveGeminiKey(env: Env, request: Request, clientApiKey?: string): Promise<string | undefined> {
  if (clientApiKey?.trim()) return clientApiKey.trim();
  const session = await readSession(env, request);
  if (!session?.username || !env.USERS_KV) return undefined;
  return (await env.USERS_KV.get(geminiKeyFor(session.username))) || undefined;
}
