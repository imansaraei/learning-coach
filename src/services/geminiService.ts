import { buildGeminiBody, geminiUrl, parseGeminiResponse, classifyCoachFailure, CoachFailure, CoachRequest, CoachReply } from './coachPrompt';
import { authService } from './authService';

// Each reader brings their own Gemini key, saved in this browser under their account.
const LEGACY_STORAGE_KEY = 'learning_coach_gemini_api_key';
const storageKey = () => `${LEGACY_STORAGE_KEY}_${authService.getCurrentUser()?.username || 'guest'}`;

export function getStoredApiKey(): string {
  if (typeof window === 'undefined') return '';
  const own = localStorage.getItem(storageKey());
  if (own) return own;

  // Keys used to be saved once per browser. Hand an old key to the first account that reads it.
  const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
  if (legacy) {
    localStorage.setItem(storageKey(), legacy);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    return legacy;
  }
  return ((import.meta as any).env?.VITE_GEMINI_API_KEY as string) || '';
}

export function saveApiKey(key: string): void {
  if (typeof window === 'undefined') return;
  if (key.trim()) {
    localStorage.setItem(storageKey(), key.trim());
  } else {
    localStorage.removeItem(storageKey());
  }
}

/** Why a coach turn failed; the reader screen shows a message per reason. */
export class CoachError extends Error {
  constructor(public reason: CoachFailure) {
    super(reason);
  }
}

/**
 * One coaching turn with the reader's own key. Goes through the Cloudflare function
 * (avoids browser region limits) and only calls Gemini directly when the function is
 * not there at all (e.g. `vite dev`). Never invents a reply.
 */
export async function askCoach(request: CoachRequest): Promise<CoachReply> {
  const apiKey = getStoredApiKey();
  if (!apiKey) throw new CoachError('no_key');

  let res: Response | null = null;
  try {
    res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...request, clientApiKey: apiKey })
    });
  } catch {
    res = null;
  }

  const isJson = res?.headers.get('content-type')?.includes('application/json');
  if (res && isJson) {
    const data = await res.json();
    if (res.ok && data?.reply) return data as CoachReply;
    throw new CoachError(classifyCoachFailure(res.status, JSON.stringify(data)));
  }

  // No function to talk to: call Gemini directly.
  try {
    const direct = await fetch(geminiUrl(apiKey), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildGeminiBody(request))
    });
    if (direct.ok) return parseGeminiResponse(await direct.json(), request);
    throw new CoachError(classifyCoachFailure(direct.status, await direct.text()));
  } catch (err) {
    if (err instanceof CoachError) throw err;
    throw new CoachError('unavailable');
  }
}
