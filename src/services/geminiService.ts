import { buildGeminiBody, geminiUrl, parseGeminiResponse, CoachRequest, CoachReply } from './coachPrompt';

// Storage key for user-provided Gemini API key
const STORAGE_KEY = 'learning_coach_gemini_api_key';

export function getStoredApiKey(): string {
  if (typeof window === 'undefined') return '';
  return localStorage.getItem(STORAGE_KEY) || ((import.meta as any).env?.VITE_GEMINI_API_KEY as string) || '';
}

export function saveApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  if (key.trim()) {
    localStorage.setItem(STORAGE_KEY, key.trim());
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

/** Thrown when neither the edge function nor a direct Gemini call can reach the coach. */
export class CoachUnavailableError extends Error {}

/**
 * One coaching turn. Tries the Cloudflare function first (server key), then a direct
 * Gemini call with the reader's own key. Never invents a reply.
 */
export async function askCoach(request: CoachRequest): Promise<CoachReply> {
  const apiKey = getStoredApiKey();

  try {
    const res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, clientApiKey: apiKey || undefined })
    });
    if (res.ok) {
      const data = (await res.json()) as CoachReply;
      if (data?.reply) return data;
    }
  } catch {
    // Function not reachable (e.g. vite dev); try the direct call.
  }

  if (apiKey) {
    try {
      const res = await fetch(geminiUrl(apiKey), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildGeminiBody(request))
      });
      if (res.ok) return parseGeminiResponse(await res.json(), request);
    } catch (err) {
      console.warn('Direct Gemini call failed:', err);
    }
  }

  throw new CoachUnavailableError('Coach unavailable');
}
