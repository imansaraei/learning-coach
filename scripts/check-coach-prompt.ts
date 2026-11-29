// Self-check for the coach contract. Run: node scripts/check-coach-prompt.ts
import assert from 'node:assert/strict';
import { buildGeminiBody, parseGeminiResponse, classifyCoachFailure, MAX_READER_TURNS, type CoachRequest } from '../src/services/coachPrompt.ts';

const base: CoachRequest = {
  book: { titleFa: 'کتاب', authorFa: 'نویسنده' },
  chapter: { number: 1, total: 4, title: 'فصل', headline: 'ایده', concept: 'توضیح', question: 'سؤال؟' },
  nextChapter: { title: 'فصل ۲', headline: 'ایدهٔ ۲' },
  earlierSummaries: [],
  conversation: [{ role: 'coach', text: 'سؤال؟' }, { role: 'reader', text: 'گوشی را شب کنار تخت می‌گذارم' }]
};
const gemini = (obj: object) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });

// A follow-up keeps the chapter open.
let r = parseGeminiResponse(gemini({ reply: 'فهمیدم.', question: 'ساعت چند؟', chapter_complete: false }), base);
assert.equal(r.chapter_complete, false);
assert.equal(r.question, 'ساعت چند؟');

// A reply that repeats the follow-up question loses it (seen live in production).
r = parseGeminiResponse(
  gemini({
    reply: 'این یک قضاوت است. بیایید ببینیم دوربین چه ثبت می‌کند. دقیقاً کجا هستید و چه ساعتی است؟',
    question: 'دقیقاً کجا هستید و چه ساعتی است؟',
    chapter_complete: false
  }),
  base
);
assert.equal(r.reply, 'این یک قضاوت است. بیایید ببینیم دوربین چه ثبت می‌کند.');
assert.equal(r.question, 'دقیقاً کجا هستید و چه ساعتی است؟');

// The main question at the end of the reply moves into the question, before the example (seen live).
r = parseGeminiResponse(
  gemini({
    reply: 'بیایید موقعیت را مثل دوربین ثبت کنیم. معمولاً کجا و کی گوشی را برمی‌دارید؟',
    question: 'مثلاً بعد از ناهار یا قبل از خواب؟',
    chapter_complete: false
  }),
  base
);
assert.equal(r.reply, 'بیایید موقعیت را مثل دوربین ثبت کنیم.');
assert.equal(r.question, 'معمولاً کجا و کی گوشی را برمی‌دارید؟ مثلاً بعد از ناهار یا قبل از خواب؟');

// A reply that is only a question stays as it is.
r = parseGeminiResponse(gemini({ reply: 'کی؟', question: 'کجا؟', chapter_complete: false }), base);
assert.equal(r.reply, 'کی؟');

// No question means the chapter is done; answer falls back to the reader's words.
r = parseGeminiResponse(gemini({ reply: 'عالی.', chapter_complete: false }), base);
assert.equal(r.chapter_complete, true);
assert.equal(r.answer, 'گوشی را شب کنار تخت می‌گذارم');

// The turn cap forces completion even if the model asks again.
const capped: CoachRequest = {
  ...base,
  conversation: Array.from({ length: MAX_READER_TURNS }, () => [
    { role: 'coach' as const, text: 'س' },
    { role: 'reader' as const, text: 'ج' }
  ]).flat()
};
r = parseGeminiResponse(gemini({ reply: 'باشه.', question: 'یک سؤال دیگر؟', chapter_complete: false }), capped);
assert.equal(r.chapter_complete, true);
assert.equal(r.question, undefined);
assert.match(JSON.stringify(buildGeminiBody(capped)), /حتماً فصل را جمع‌بندی کنید/);

// No bridge on the last chapter.
r = parseGeminiResponse(
  gemini({ reply: 'تمام.', chapter_complete: true, next_chapter_bridge: 'x' }),
  { ...base, nextChapter: null }
);
assert.equal(r.next_chapter_bridge, undefined);

// Failures map to what the reader is told.
assert.equal(classifyCoachFailure(429), 'quota');
assert.equal(classifyCoachFailure(401, '{"error":"NO_API_KEY"}'), 'no_key');
assert.equal(classifyCoachFailure(400, '{"error":{"message":"API key not valid. Please pass a valid API key."}}'), 'invalid_key');
assert.equal(classifyCoachFailure(400, '{"error":{"message":"Invalid JSON payload"}}'), 'unavailable');
assert.equal(classifyCoachFailure(403), 'invalid_key');
assert.equal(classifyCoachFailure(500), 'unavailable');

console.log('coach prompt checks passed');
