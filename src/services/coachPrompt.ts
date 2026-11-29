// One coaching prompt, shared by the browser and the Cloudflare function (functions/api/coach.ts).
// Keep this file free of browser-only APIs.

export const GEMINI_MODEL = 'gemini-2.5-flash';
export const MAX_READER_TURNS = 3;

export interface ChatTurn {
  role: 'coach' | 'reader';
  text: string;
}

export interface CoachRequest {
  book: { titleFa: string; authorFa: string; frameworkNameFa?: string };
  chapter: {
    number: number;
    total: number;
    title: string;
    headline: string;
    concept: string;
    question: string;
    contextHint?: string;
  };
  nextChapter?: { title: string; headline: string } | null;
  earlierSummaries: string[];
  conversation: ChatTurn[];
}

export interface CoachReply {
  reply: string;
  question?: string;
  chapter_complete: boolean;
  chapter_summary?: string;
  answer?: string;
  next_chapter_bridge?: string;
}

const SYSTEM_INSTRUCTION = `شما مربی شخصی تغییر رفتار هستید و خواننده را فصل به فصل در یک کتاب همراهی می‌کنید. هر فصل یک ایدهٔ کتاب را معرفی می‌کند و شما در یک گفتگوی کوتاه کمک می‌کنید خواننده آن ایده را روی زندگی واقعی خودش پیاده کند.

شیوهٔ کار شما:
- مثل یک مربی واقعی حرف بزنید: گرم، صریح، کوتاه. فارسی ساده و روزمرهٔ نوشتاری، با «شما». بدون ادبیات فاخر، بدون شعار، بدون تعریف و تمجید.
- حرف خواننده را تکرار نکنید. در هر پاسخ یک نکتهٔ تازه اضافه کنید: چیزی که موقعیت او را به ایدهٔ این فصل وصل می‌کند و شاید خودش ندیده باشد.
- جملهٔ خواننده را عیناً نقل نکنید و داخل گیومه نگذارید.
- پاسخ را با جمله‌های کلیشه‌ای مثل «متوجه شدم»، «ممنون که گفتید» یا «چه خوب» شروع نکنید. مستقیم سر اصل مطلب بروید.
- هر بار فقط یک سؤال بپرسید.
- اگر پاسخ کلی یا مبهم است، دنبال جزئیات عینی بروید: کی، کجا، با چه کسی، دقیقاً چه کاری.
- اگر پاسخ به اندازهٔ کافی مشخص است، فصل را جمع‌بندی کنید. گفتگو را بی‌دلیل طولانی نکنید.
- هر جا به کار می‌آید، به چیزهایی که خواننده در فصل‌های قبل گفته اشاره کنید.
- چیزی را که خواننده نگفته از خودتان نسازید.
- reply بین ۲۵ تا ۷۰ کلمه باشد.

نمونه (موضوع دیگر، فقط برای لحن):
خواننده: «عصرها بعد از جلسه‌ها می‌روم سراغ یخچال و یک چیزی می‌خورم.»
پاسخ بد: «متوجه شدم. شما عصرها بعد از جلسه‌ها سراغ یخچال می‌روید و چیزی می‌خورید.»
پاسخ خوب: «پس ماجرا با گرسنگی شروع نمی‌شود، با تمام شدن جلسه شروع می‌شود. یخچالِ دم دست و خستگیِ بعد از جلسه کار را می‌کنند، نه ضعف اراده.»

خروجی فقط JSON مطابق اسکیما است:
- reply: پاسخ شما به آخرین حرف خواننده، با جمله‌های کامل. سؤال بعدی را اینجا نیاورید و جمله را نیمه‌کاره رها نکنید.
- question: سؤال بعدی شما، یک جملهٔ کامل، فقط وقتی فصل تمام نشده است.
- chapter_complete: آیا فصل تمام است.
- وقتی chapter_complete درست است:
  - chapter_summary: یک یا دو جمله که با «ما» شروع می‌شود و با جزئیات خود خواننده (رفتار، جا، زمان، ابزار) می‌گوید در این فصل به چه رسیدیم. کلی‌گویی نکنید.
  - answer: پاسخ عینی و نهایی خواننده، فشرده و با زبان خود او، حداکثر ۲۰ کلمه.
  - next_chapter_bridge: اگر فصل بعدی وجود دارد، یک یا دو جمله که شما هنگام شروع فصل بعد به خواننده می‌گویید. با جزئیات موقعیت خود او شروع کنید و ایدهٔ فصل بعد را مثل قدم بعدی برای همان موقعیت معرفی کنید.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    reply: { type: 'STRING' },
    question: { type: 'STRING' },
    chapter_complete: { type: 'BOOLEAN' },
    chapter_summary: { type: 'STRING' },
    answer: { type: 'STRING' },
    next_chapter_bridge: { type: 'STRING' }
  },
  required: ['reply', 'chapter_complete']
};

export function readerTurnCount(conversation: ChatTurn[]): number {
  return conversation.filter((t) => t.role === 'reader').length;
}

function buildPrompt(req: CoachRequest): string {
  const { book, chapter, nextChapter, earlierSummaries, conversation } = req;
  const turns = readerTurnCount(conversation);
  const mustFinish = turns >= MAX_READER_TURNS;

  const lines = [
    `کتاب: ${book.titleFa} اثر ${book.authorFa}${book.frameworkNameFa ? ` (مدل: ${book.frameworkNameFa})` : ''}`,
    `فصل ${chapter.number} از ${chapter.total}: ${chapter.title}`,
    `ایدهٔ اصلی فصل: ${chapter.headline}`,
    `توضیح فصل: ${chapter.concept}`,
    `تمرین فصل: ${chapter.question}`,
    chapter.contextHint ? `راهنمای تمرین: ${chapter.contextHint}` : '',
    '',
    earlierSummaries.length
      ? `آنچه در فصل‌های قبل با هم به آن رسیدیم:\n${earlierSummaries.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
      : 'این اولین فصل است.',
    '',
    nextChapter
      ? `فصل بعد: ${nextChapter.title} (ایده: ${nextChapter.headline})`
      : 'این آخرین فصل کتاب است؛ بعد از آن خواننده برنامهٔ نهایی خود را می‌بیند. next_chapter_bridge لازم نیست.',
    '',
    'گفتگوی این فصل تا اینجا:',
    ...conversation.map((t) => `${t.role === 'coach' ? 'مربی' : 'خواننده'}: ${t.text}`),
    '',
    mustFinish
      ? 'این آخرین پاسخ خواننده در این فصل است. حتماً فصل را جمع‌بندی کنید (chapter_complete = true).'
      : `خواننده تا اینجا ${turns} بار پاسخ داده است (حداکثر ${MAX_READER_TURNS}).`
  ];
  return lines.filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

export type CoachFailure = 'no_key' | 'invalid_key' | 'quota' | 'unavailable';

/** Maps an HTTP status (and error text) from /api/coach or Gemini to what the reader should be told. */
export function classifyCoachFailure(status: number, detail = ''): CoachFailure {
  if (detail.includes('NO_API_KEY')) return 'no_key';
  if (status === 429) return 'quota';
  if (status === 401 || status === 403) return 'invalid_key';
  if (status === 400 && /API[ _]?key/i.test(detail)) return 'invalid_key';
  return 'unavailable';
}

/** Request body for Gemini's generateContent REST endpoint. */
export function buildGeminiBody(req: CoachRequest) {
  return {
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    contents: [{ role: 'user', parts: [{ text: buildPrompt(req) }] }],
    generationConfig: {
      temperature: 0.7,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA
    }
  };
}

export function geminiUrl(apiKey: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
}

/**
 * The model sometimes ends `reply` with a question: either the same one it returns in
 * `question` (the reader would see it twice) or the main question, with `question`
 * holding only an example. Move trailing questions out of the reply into the question,
 * dropping exact repeats. A reply that is only questions stays as it is.
 */
function separateQuestions(reply: string, question: string): { reply: string; question: string } {
  const sentences = reply.match(/[^.!?؟]+[.!?؟]*/g) || [reply];
  let split = sentences.length;
  while (split > 0 && /[?؟]\s*$/.test(sentences[split - 1])) split--;
  if (split === 0 || split === sentences.length) return { reply, question };

  const moved = sentences
    .slice(split)
    .map((s) => s.trim())
    .filter((s) => !question.includes(s));
  return {
    reply: sentences.slice(0, split).join('').trim(),
    question: [...moved, question].join(' ')
  };
}

/** Turns Gemini's raw response into a CoachReply, enforcing the turn cap. */
export function parseGeminiResponse(raw: any, req: CoachRequest): CoachReply {
  const text = raw?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned no content');
  const parsed = JSON.parse(text) as CoachReply;
  if (!parsed.reply) throw new Error('Gemini reply is empty');

  const forceComplete = readerTurnCount(req.conversation) >= MAX_READER_TURNS;
  const complete = Boolean(parsed.chapter_complete) || forceComplete || !parsed.question?.trim();
  const lastReader = [...req.conversation].reverse().find((t) => t.role === 'reader')?.text || '';
  const rawQuestion = complete ? undefined : parsed.question?.trim();
  const { reply, question } = rawQuestion
    ? separateQuestions(parsed.reply.trim(), rawQuestion)
    : { reply: parsed.reply.trim(), question: undefined };

  return {
    reply,
    question,
    chapter_complete: complete,
    chapter_summary: complete ? parsed.chapter_summary?.trim() || undefined : undefined,
    answer: complete ? parsed.answer?.trim() || lastReader : undefined,
    next_chapter_bridge: complete && req.nextChapter ? parsed.next_chapter_bridge?.trim() || undefined : undefined
  };
}
