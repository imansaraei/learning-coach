// Cloudflare Pages Function: /api/coach
// Runs one coaching turn with the reader's Gemini key: their own from Settings, else the one the admin set.
import { buildGeminiBody, geminiUrl, parseGeminiResponse, CoachRequest } from '../../src/services/coachPrompt';
import { resolveGeminiKey, Env } from '../../src/server/auth';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const { clientApiKey, ...coachRequest } = (await request.json()) as CoachRequest & { clientApiKey?: string };
    const apiKey = await resolveGeminiKey(env, request, clientApiKey);
    if (!apiKey) {
      return json({ error: 'NO_API_KEY', message: 'No Gemini key for this reader.' }, 401);
    }
    if (!coachRequest?.chapter || !Array.isArray(coachRequest.conversation)) {
      return json({ error: 'BAD_REQUEST', message: 'chapter and conversation are required.' }, 422);
    }

    const response = await fetch(geminiUrl(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildGeminiBody(coachRequest))
    });
    if (!response.ok) {
      return json({ error: 'UPSTREAM_ERROR', details: await response.text() }, response.status);
    }

    return json(parseGeminiResponse(await response.json(), coachRequest));
  } catch (err: any) {
    return json({ error: 'SERVER_ERROR', message: err?.message || 'Unknown error' }, 500);
  }
};
