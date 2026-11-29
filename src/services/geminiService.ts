import { buildGeminiBody, geminiUrl, parseGeminiResponse, classifyCoachFailure, CoachFailure, CoachRequest, CoachReply } from './coachPrompt';
import { authService } from './authService';

// A reader's own Gemini key, saved in this browser under their account. When they have none,
// the server uses the key the admin set for them (looked up from the sign-in token).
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

/** True when the reader has a key of their own, or the admin gave them one (as of sign-in). */
export function readerHasGeminiKey(): boolean {
  return Boolean(getStoredApiKey()) || Boolean(authService.getCurrentUser()?.hasGeminiKey);
}

/**
 * One coaching turn. Goes through the Cloudflare function, which uses the reader's own
 * key or else the key the admin set for them. Only calls Gemini directly from the browser
 * when the function is not there at all (e.g. `vite dev`) and the reader has their own key.
 * Never invents a reply.
 */
export async function askCoach(request: CoachRequest): Promise<CoachReply> {
  const apiKey = getStoredApiKey();
  const session = authService.sessionHeaders();
  if (!apiKey && !session.Authorization) throw new CoachError('no_key');

  let res: Response | null = null;
  try {
    res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...session },
      body: JSON.stringify({ ...request, clientApiKey: apiKey || undefined })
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

  // No function to talk to: call Gemini directly, which needs the reader's own key.
  if (!apiKey) throw new CoachError('no_key');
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
