// Cloudflare Pages Function: /api/coach
// Runs one coaching turn on the edge so the Gemini key stays server-side.
import { buildGeminiBody, geminiUrl, parseGeminiResponse, CoachRequest } from '../../src/services/coachPrompt';

interface Env {
  GEMINI_API_KEY?: string;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    const { clientApiKey, ...coachRequest } = (await request.json()) as CoachRequest & { clientApiKey?: string };
    const apiKey = env.GEMINI_API_KEY || clientApiKey;
    if (!apiKey) {
      return json({ error: 'NO_API_KEY', message: 'No Gemini API key available on server or client.' }, 400);
    }
    if (!coachRequest?.chapter || !Array.isArray(coachRequest.conversation)) {
      return json({ error: 'BAD_REQUEST', message: 'chapter and conversation are required.' }, 400);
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
