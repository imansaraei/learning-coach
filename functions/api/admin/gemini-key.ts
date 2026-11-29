// Cloudflare Pages Function: /api/admin/gemini-key
// Admin sets (PUT) or removes (DELETE) the Gemini key used for one user.
// The key is stored on its own, never returned; the user list only shows its last 4 characters.
import { geminiKeyFor, isAdmin, json, Env } from '../../../src/server/auth';

const KV_USERS_KEY = 'learning_coach_registered_users_v1';

async function userExists(env: Env, username: string): Promise<boolean> {
  const raw = await env.USERS_KV?.get(KV_USERS_KEY);
  const users: { username: string }[] = raw ? JSON.parse(raw) : [];
  return users.some((u) => u.username.toLowerCase() === username);
}

export const onRequestPut = async ({ request, env }: { request: Request; env: Env }) => {
  if (!(await isAdmin(env, request))) return json({ error: 'UNAUTHORIZED', message: 'Admin sign-in required.' }, 401);
  if (!env.USERS_KV) return json({ error: 'KV_NOT_BOUND', message: 'No KV storage available on server.' }, 503);

  const { username, apiKey } = (await request.json().catch(() => ({}))) as { username?: string; apiKey?: string };
  const cleanUsername = String(username || '').trim().toLowerCase();
  const cleanKey = String(apiKey || '').trim();

  if (!cleanKey || cleanKey.length < 20 || /\s/.test(cleanKey)) {
    return json({ error: 'INVALID_KEY', message: 'کلید Gemini معتبر به نظر نمی‌رسد.' }, 400);
  }
  if (!(await userExists(env, cleanUsername))) {
    return json({ error: 'NOT_FOUND', message: 'کاربر یافت نشد.' }, 404);
  }

  await env.USERS_KV.put(geminiKeyFor(cleanUsername), cleanKey);
  return json({ success: true, username: cleanUsername, geminiKeyLast4: cleanKey.slice(-4) });
};

export const onRequestDelete = async ({ request, env }: { request: Request; env: Env }) => {
  if (!(await isAdmin(env, request))) return json({ error: 'UNAUTHORIZED', message: 'Admin sign-in required.' }, 401);
  const username = new URL(request.url).searchParams.get('username')?.trim().toLowerCase();
  if (!username) return json({ error: 'MISSING_USERNAME', message: 'نام کاربری الزامی است.' }, 400);

  await env.USERS_KV?.delete(geminiKeyFor(username));
  return json({ success: true, username });
};
