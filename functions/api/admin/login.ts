// Cloudflare Pages Function: /api/admin/login
// Checks the admin password (Cloudflare secret ADMIN_PASSWORD) and returns an admin session token.
import { createSession, deleteSession, json, secretsMatch, Env, ADMIN_SESSION_TTL } from '../../../src/server/auth';

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.ADMIN_PASSWORD) {
    return json({ error: 'ADMIN_NOT_CONFIGURED', message: 'گذرواژهٔ مدیر روی سرور تنظیم نشده است.' }, 503);
  }
  if (!env.USERS_KV) {
    return json({ error: 'KV_NOT_BOUND', message: 'No KV storage available on server.' }, 503);
  }

  const { password } = (await request.json().catch(() => ({}))) as { password?: string };
  if (!password || !(await secretsMatch(password.trim(), env.ADMIN_PASSWORD))) {
    return json({ error: 'INVALID_ADMIN_PASSWORD', message: 'گذرواژه مدیر نادرست است.' }, 401);
  }

  const token = await createSession(env.USERS_KV, { role: 'admin' }, ADMIN_SESSION_TTL);
  return json({ success: true, token });
};

// Ends the admin session.
export const onRequestDelete = async ({ request, env }: { request: Request; env: Env }) => {
  await deleteSession(env, request);
  return json({ success: true });
};
