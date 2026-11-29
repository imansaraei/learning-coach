// Cloudflare Pages Function: /api/auth/logout
// Ends the session named by the `Authorization: Bearer` token.
import { deleteSession, json, Env } from '../../../src/server/auth';

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  await deleteSession(env, request);
  return json({ success: true });
};
