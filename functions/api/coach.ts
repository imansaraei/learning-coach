// Cloudflare Pages Function: /api/coach
// Runs one coaching turn with the reader's own Gemini key (each reader brings their own).
import { buildGeminiBody, geminiUrl, parseGeminiResponse, CoachRequest } from '../../src/services/coachPrompt';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export const onRequestPost = async ({ request }: { request: Request }) => {
  try {
    const { clientApiKey, ...coachRequest } = (await request.json()) as CoachRequest & { clientApiKey?: string };
    if (!clientApiKey) {
      return json({ error: 'NO_API_KEY', message: 'Add your own Gemini API key in Settings.' }, 401);
    }
    if (!coachRequest?.chapter || !Array.isArray(coachRequest.conversation)) {
      return json({ error: 'BAD_REQUEST', message: 'chapter and conversation are required.' }, 422);
    }

    const response = await fetch(geminiUrl(clientApiKey), {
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
