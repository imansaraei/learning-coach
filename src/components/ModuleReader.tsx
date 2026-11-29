import React, { useState, useEffect, useRef } from 'react';
import { BookCurriculum, ModuleData } from '../types/curriculum';
import { speechService } from '../services/speechService';
import { askCoach, readerHasGeminiKey, CoachError } from '../services/geminiService';
import { ChatTurn, CoachFailure } from '../services/coachPrompt';
import { playPageTurnSound } from '../services/soundService';
import { LivingInkText } from './LivingInkText';
import { twMerge } from 'tailwind-merge';
import { Mic, MicOff, Volume2, VolumeX, ArrowLeft, X, Check, RotateCw, RotateCcw } from 'lucide-react';

interface ModuleReaderProps {
  book: BookCurriculum;
  moduleIndex: number;
  userState: Record<string, any>;
  onUpdateBookState: (update: (state: Record<string, any>) => Record<string, any>) => void;
  onGoToNextModule: () => void;
  onShowBlueprint: () => void;
  onCloseBook: () => void;
  onRestartBook: () => void;
  onOpenSettings: () => void;
  isAudioMuted: boolean;
  onToggleAudioMute: () => void;
}

/** What is stored per chapter under userState.chapters[index]. */
interface ChapterRecord {
  conversation: ChatTurn[];
  complete?: boolean;
  offline?: boolean;
  summary?: string;
  bridgeToNext?: string;
}

type Phase = 'read' | 'explain' | 'coach';

const STEPS = ['مدل', 'توضیح', 'گفتگو', 'جمع‌بندی'];
const STEP_PHASES: (Phase | null)[] = ['read', 'explain', 'coach', null];

const fa = (n: number) => n.toLocaleString('fa-IR');

const COACH_ERROR_TEXT: Record<CoachFailure, string> = {
  no_key: 'هنوز کلید Gemini برای شما تنظیم نشده است. پاسخ شما ذخیره شده است. کلید خودتان را در تنظیمات وارد کنید یا از مدیر بخواهید برایتان کلید بگذارد.',
  invalid_key: 'کلید Gemini کار نمی‌کند. پاسخ شما ذخیره شده است. اگر کلید را خودتان وارد کرده‌اید، آن را در تنظیمات بررسی کنید؛ اگر مدیر برایتان گذاشته، به او خبر دهید.',
  quota: 'سهمیهٔ امروز کلید Gemini شما تمام شده است. پاسخ شما ذخیره شده است. بعداً دوباره امتحان کنید یا بدون بازخورد مربی ادامه دهید.',
  unavailable: 'الان به مربی دسترسی نداریم. پاسخ شما ذخیره شده است. دوباره امتحان کنید یا بدون بازخورد مربی ادامه دهید.'
};

// Pre-crafted reflection sparks tailored for each book
const getPreCraftedSparks = (bookId: string, moduleIdx: number): string[] => {
  switch (bookId) {
    case 'situated':
      if (moduleIdx === 0) return ['حذف گوشی از اتاق خواب', 'بستن تب‌های مرورگر قبل از خواب', 'تغییر محل نشستن در اتاق'];
      if (moduleIdx === 1) return ['گفت‌وگوی درونی منفی حین شکست', 'احساس نیاز به انجام همه‌چیز', 'تفسیر چالش به عنوان ناتوانی'];
      return ['بستن قرارداد تعهد با دوستم', 'پیوستن به گروه مطالعه عمیق', 'تعیین مربی و ناظر هفتگی'];
    case 'power-of-habit':
      if (moduleIdx === 0) return ['احساس خستگی در ساعت ۳ عصر', 'نوتیفیکیشن برنامه‌های پیام‌رسان', 'ورود به منزل بعد از کار'];
      if (moduleIdx === 1) return ['گشت‌وگذار ناخودآگاه در گوشی', 'خوردن شیرینی با چای عصرانه', 'به تعویق انداختن شروع پروژه'];
      return ['نیاز به وقفه ذهنی ۵ دقیقه‌ای', 'تسکین اضطراب قبل از جلسه', 'نیاز به ارتباط اجتماعی با همکار'];
    case 'atomic-habits':
      if (moduleIdx === 0) return ['من نویسنده‌ای منظم هستم', 'من فردی سالم و پرانرژی هستم', 'من یادگیرنده‌ای متمرکز هستم'];
      if (moduleIdx === 1) return ['قرار دادن کتاب روی بالش صبحگاهی', 'پنهان کردن کنترل تلویزیون در کمد', 'آماده کردن قمقمه آب روی میز'];
      return ['بعد از نوشیدن چای صبح، ۲ صفحه بخوانم', 'بعد از نشستن پشت میز، برنامه روز را بنویسم', 'فقط ۱ پاراگراف نوشتن'];
    case 'thinking-fast-slow':
      if (moduleIdx === 0) return ['قضاوت شتاب‌زده درباره پیام همکار', 'تصمیم آنی برای خرید آنلاین', 'پاسخ دادن هیجانی در بحث'];
      if (moduleIdx === 1) return ['فراموش کردن نرخ پایه آماری', 'تمرکز فقط بر شواهد در دسترس (WYSIATI)', 'اطمینان کاذب بر اساس حس اولیه'];
      return ['قانون ۱۰ دقیقه توقف اجباری', 'نوشتن شواهد مخالف روی کاغذ', 'پروتکل بررسی ۵ سؤال معکوس'];
    case 'crucial-conversations':
      if (moduleIdx === 0) return ['میل به برنده شدن در بحث', 'ترس از به هم خوردن رابطه', 'دفاع از موضع شخصی به‌جای کشف حقیقت'];
      if (moduleIdx === 1) return ['سکوت گزنده و طعنه زدن', 'حمله کلامی و برچسب زدن', 'عقب‌نشینی منفعلانه'];
      return ['بیان هدف مشترک در آغاز گفت‌وگو', 'تأکید بر احترام و امنیت روانی', 'شفاف کردن نیت مثبت پنهان'];
    case 'creative-confidence':
      if (moduleIdx === 0) return ['ترس از قضاوت و تمسخر همکاران', 'وسواس کامل بودن قبل از شروع', 'حس این که من ذاتاً خلاق نیستم'];
      if (moduleIdx === 1) return ['اشتراک وویس ۳ دقیقه‌ای با دوستم', 'نوشتن پیش‌نویس بدون ویرایش', 'نشان دادن طرح به یک مخاطب امن'];
      return ['ساخت ماک‌آپ کاغذی در ۳۰ دقیقه', 'طراحی تست ۱ صفحه‌ای ایده', 'گرفتن بازخورد از ۳ کاربر تا فردا'];
    case 'im-ok-youre-ok':
      if (moduleIdx === 0) return ['فعال شدن والد سرزنش‌گر', 'احساس کودک بی‌پناه یا هراسان', 'قهر کردن و واکنش لجبازانه'];
      if (moduleIdx === 1) return ['تله من ناخوبم - تو خوبی (حقارت)', 'تله من خوبم - تو ناخوبی (تکبر)', 'تصمیم آگاهانه به من خوبم - تو خوبی'];
      if (moduleIdx === 2) return ['پاسخ آرام و فکت‌محور بالغ', 'قطع تراکنش متقاطع و پرخاشگری', 'دعوت طرف مقابل به وضعیت بالغ'];
      return ['وقفه ۱۰ ثانیه‌ای قبل از پاسخ', 'شمارش تا ۱۰ برای ورود بالغ', 'پاسخ بالغ در جلسه کاری فردا'];
    case 'friendship':
      if (moduleIdx === 0) return ['ستون حس مثبت قوی اما پایداری ضعیف', 'کمرنگ شدن عمل متقابل به خاطر مشغله', 'فاصله گرفتن از یک دوست قدیمی و اصیل'];
      if (moduleIdx === 1) return ['دوست صمیمی که ماه‌هاست ندیدمش', 'اولویت دادن کار به جای حلقه ۵ نفره', 'بسنده کردن به لایک استوری به جای گفتگو'];
      if (moduleIdx === 2) return ['رابطه یک‌طرفه و پر از گلایه دائمی', 'دوستی غیرقابل‌پیش‌بینی با تنش پنهان', 'تخلیه انرژی بعد از هر بار معاشرت'];
      return ['ارسال ویس ۲ دقیقه‌ای صمیمی همین امروز', 'تنظیم قرار قهوه ۴۵ دقیقه‌ای بدون گوشی', 'کاهش زمان معاشرت با رابطه فرساینده'];
    default:
      return ['تأمل در موقعیت واقعی', 'شناسایی نشانه آغازین', 'طراحی اقدام جایگزین'];
  }
};


const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full bg-[#20140c] px-6 py-3 text-sm font-bold text-[#f2ca50] shadow-md transition-[transform,background-color] duration-150 ease-out hover:bg-[#342014] active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100';
const secondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-[#694e24] transition-colors duration-150 hover:bg-[#e9dcc2] hover:text-[#22180f] disabled:opacity-40';

export const ModuleReader: React.FC<ModuleReaderProps> = ({
  book,
  moduleIndex,
  userState,
  onUpdateBookState,
  onGoToNextModule,
  onShowBlueprint,
  onCloseBook,
  onRestartBook,
  onOpenSettings,
  isAudioMuted,
  onToggleAudioMute,
}) => {
  const currentModule: ModuleData = book.modules[moduleIndex];
  const lesson = currentModule.staticCoreLesson;
  const prompt = currentModule.interactivePrompt;
  const totalModules = book.modules.length;
  const isLastModule = moduleIndex === totalModules - 1;

  const chapters: Record<number, ChapterRecord> = userState?.chapters || {};
  const record: ChapterRecord | undefined = chapters[moduleIndex];
  const openingTurn: ChatTurn = { role: 'coach', text: prompt.question };
  const conversation: ChatTurn[] = record?.conversation?.length ? record.conversation : [openingTurn];
  const isComplete = Boolean(record?.complete);
  const hasReplied = conversation.some((t) => t.role === 'reader');
  const bridgeIn = chapters[moduleIndex - 1]?.bridgeToNext;

  const [phase, setPhase] = useState<Phase>('read');
  const [userInput, setUserInput] = useState<string>('');
  const [isListening, setIsListening] = useState<boolean>(false);
  const [stopListeningFn, setStopListeningFn] = useState<(() => void) | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [coachError, setCoachError] = useState<CoachFailure | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [freshFrom, setFreshFrom] = useState<number>(Infinity); // coach turns at or after this index type themselves out

  const reflectionSparks = getPreCraftedSparks(book.id, moduleIndex);
  const hasApiKey = readerHasGeminiKey();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const lessonSpeech = `${currentModule.title}. ${lesson.headline} ${lesson.concept}`;

  const goToPhase = (next: Phase) => {
    setPhase(next);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    setUserInput('');
    setCoachError(null);
    setFreshFrom(Infinity);
    goToPhase('read');
    speechService.stop();
    if (!isAudioMuted) speechService.speak(lessonSpeech);

    return () => {
      speechService.stop();
      if (stopListeningFn) stopListeningFn();
    };
  }, [moduleIndex, book.id]);

  // Keep the newest message in view while the conversation grows.
  useEffect(() => {
    if (phase === 'coach' && hasReplied) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [conversation.length, isLoading, isComplete, coachError, phase]);

  const saveChapter = (patch: Partial<ChapterRecord>, extra: Record<string, any> = {}) => {
    onUpdateBookState((state) => {
      const all: Record<number, ChapterRecord> = state.chapters || {};
      return {
        ...state,
        ...extra,
        chapters: { ...all, [moduleIndex]: { ...(all[moduleIndex] || { conversation: [] }), ...patch } }
      };
    });
  };

  const latestCoachText = () =>
    [...conversation].reverse().find((t) => t.role === 'coach')?.text || prompt.question;

  const handleToggleAudio = () => {
    if (isAudioMuted) speechService.speak(phase === 'coach' ? latestCoachText() : lessonSpeech);
    else speechService.stop();
    onToggleAudioMute();
  };

  const toggleListening = () => {
    if (isListening) {
      if (stopListeningFn) stopListeningFn();
      setIsListening(false);
      setStopListeningFn(null);
    } else {
      setSpeechError(null);
      const stop = speechService.startListening(
        (transcript) => setUserInput((prev) => (prev ? `${prev} ${transcript}` : transcript)),
        (listeningState) => setIsListening(listeningState),
        (err) => {
          setSpeechError(err);
          setIsListening(false);
        }
      );
      setStopListeningFn(() => stop);
    }
  };

  const handleSparkClick = (sparkText: string) => {
    setUserInput((prev) => (prev ? `${prev} ${sparkText}` : sparkText));
    textareaRef.current?.focus();
  };

  // Ask the coach to answer the conversation as it stands (last turn is the reader's).
  const runCoachTurn = async (conv: ChatTurn[]) => {
    setIsLoading(true);
    setCoachError(null);
    const earlierSummaries = book.modules
      .slice(0, moduleIndex)
      .map((_, i) => chapters[i]?.summary)
      .filter((s): s is string => Boolean(s));
    const nextModule = book.modules[moduleIndex + 1];

    try {
      const reply = await askCoach({
        book: { titleFa: book.titleFa, authorFa: book.authorFa, frameworkNameFa: book.frameworkNameFa },
        chapter: {
          number: moduleIndex + 1,
          total: totalModules,
          title: currentModule.title,
          headline: lesson.headline,
          concept: lesson.concept,
          question: prompt.question,
          contextHint: prompt.contextHint
        },
        nextChapter: nextModule
          ? { title: nextModule.title, headline: nextModule.staticCoreLesson.headline }
          : null,
        earlierSummaries,
        conversation: conv
      });

      const nextConv: ChatTurn[] = [...conv, { role: 'coach', text: reply.reply }];
      if (reply.question) nextConv.push({ role: 'coach', text: reply.question });
      setFreshFrom(conv.length);

      if (reply.chapter_complete) {
        saveChapter(
          { conversation: nextConv, complete: true, summary: reply.chapter_summary, bridgeToNext: reply.next_chapter_bridge },
          {
            [prompt.stateTargetKey]: reply.answer,
            status: isLastModule ? 'completed_blueprint' : 'in_progress'
          }
        );
      } else {
        saveChapter({ conversation: nextConv });
      }

      if (!isAudioMuted) speechService.speak([reply.reply, reply.question].filter(Boolean).join(' '));
    } catch (err) {
      console.error('Coach turn failed:', err);
      setCoachError(err instanceof CoachError ? err.reason : 'unavailable');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = userInput.trim();
    if (!text || isLoading) return;
    if (isListening && stopListeningFn) {
      stopListeningFn();
      setIsListening(false);
    }
    const conv: ChatTurn[] = [...conversation, { role: 'reader', text }];
    saveChapter({ conversation: conv });
    setUserInput('');
    runCoachTurn(conv);
  };

  // No coach reachable: keep the reader's own words and let them move on, without faking feedback.
  const handleContinueWithoutCoach = () => {
    const answers = conversation.filter((t) => t.role === 'reader').map((t) => t.text);
    saveChapter(
      { conversation, complete: true, offline: true },
      {
        [prompt.stateTargetKey]: answers.join(' — '),
        status: isLastModule ? 'completed_blueprint' : 'in_progress'
      }
    );
    setCoachError(null);
  };

  const handleNext = () => {
    playPageTurnSound();
    if (isLastModule) onShowBlueprint();
    else onGoToNextModule();
  };

  const activeStep = phase === 'read' ? 0 : phase === 'explain' ? 1 : isComplete ? 3 : 2;

  // ---------------------------------------------------------------------------
  // Step 1: read the one idea of this chapter
  // ---------------------------------------------------------------------------
  const renderRead = () => (
    <>
      {bridgeIn && (
        <div className="mb-8 rounded-xl border border-[#e2d5bd] bg-[#fbf8f0] p-4">
          <p className="mb-1 text-xs font-bold text-[#785b30]">مربی شما</p>
          <p className="text-[15px] leading-8 text-[#162744]">{bridgeIn}</p>
        </div>
      )}

      <p className="mb-2 text-xs font-bold text-[#785b30]">
        فصل {fa(moduleIndex + 1)} · حدود {fa(currentModule.estimatedMinutes)} دقیقه
      </p>
      <h1 className="mb-6 font-garamond text-2xl font-extrabold leading-snug text-[#22180f] sm:text-3xl">
        {currentModule.title}
      </h1>

      <p className="mb-8 border-s-4 border-[#c9a45c] ps-4 text-lg font-bold leading-9 text-[#2a1d0f] sm:text-xl sm:leading-10">
        {lesson.headline}
      </p>

      {lesson.diagramSteps && lesson.diagramSteps.length > 0 && (
        <section className="mb-8" aria-labelledby="model-heading">
          <h2 id="model-heading" className="mb-3 text-sm font-bold text-[#694e24]">
            مدل این فصل در {fa(lesson.diagramSteps.length)} قدم
          </h2>
          <ol className="space-y-2">
            {lesson.diagramSteps.map((step, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 rounded-xl border border-[#e2d5bd] bg-[#fbf8f0] p-3 sm:p-4"
              >
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#d4af37]/35 text-xs font-bold text-[#3c2f00]">
                  {fa(idx + 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#3a2c1d]">{step.label}</p>
                  <p className="mt-0.5 text-sm leading-7 text-[#4f4639]">{step.description}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      <button type="button" onClick={() => goToPhase('explain')} className={`${primaryButton} w-full sm:w-auto`}>
        <span>ادامه: توضیح کامل این فصل</span>
        <ArrowLeft className="h-4 w-4" />
      </button>
    </>
  );

  // ---------------------------------------------------------------------------
  // Step 2: the full explanation of the chapter's idea
  // ---------------------------------------------------------------------------
  const renderExplain = () => (
    <>
      <p className="mb-2 text-xs font-bold text-[#785b30]">فصل {fa(moduleIndex + 1)} · {currentModule.title}</p>
      <h1 className="mb-6 font-garamond text-2xl font-extrabold leading-snug text-[#22180f] sm:text-3xl">
        توضیح کامل این فصل
      </h1>

      <p className="mb-8 whitespace-pre-line text-base leading-9 text-[#2c2a26]">{lesson.concept}</p>

      {lesson.keyTakeaway && (
        <div className="mb-10 rounded-xl border-2 border-[#c9a45c] bg-[#fbf8f0] p-4">
          <p className="mb-1 text-xs font-bold text-[#5c4013]">نکتهٔ کلیدی</p>
          <p className="text-[15px] font-semibold leading-8 text-[#1f1911]">{lesson.keyTakeaway}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => goToPhase('coach')} className={primaryButton}>
          <span>{isComplete ? 'دیدن گفتگو با مربی' : hasReplied ? 'ادامهٔ گفتگو با مربی' : 'شروع گفتگو با مربی'}</span>
          <ArrowLeft className="h-4 w-4" />
        </button>
        <button type="button" onClick={() => goToPhase('read')} className={secondaryButton}>
          بازگشت به مدل
        </button>
      </div>
    </>
  );

  // ---------------------------------------------------------------------------
  // Step 3: a short conversation with the coach, ending in a summary
  // ---------------------------------------------------------------------------
  const renderCoach = () => (
    <>
      <p className="mb-6 text-xs font-bold text-[#785b30]">
        تمرین فصل {fa(moduleIndex + 1)} · {currentModule.title}
      </p>

      <ol className="space-y-3" aria-live="polite">
        {conversation.map((turn, idx) => {
          const isCoach = turn.role === 'coach';
          const startsGroup = idx === 0 || conversation[idx - 1].role !== turn.role;
          return (
            <li key={idx} className={`flex flex-col ${isCoach ? 'items-start' : 'items-end'}`}>
              {startsGroup && (
                <span className="mb-1 px-1 text-xs font-bold text-[#785b30]">{isCoach ? 'مربی' : 'شما'}</span>
              )}
              <div
                className={
                  isCoach
                    ? 'max-w-[90%] rounded-2xl rounded-ss-md border border-[#e2d5bd] bg-[#fbf8f0] px-4 py-3 text-[15px] leading-8 text-[#162744]'
                    : 'max-w-[85%] whitespace-pre-line rounded-2xl rounded-se-md bg-[#2a1d12] px-4 py-3 text-[15px] leading-8 text-[#f4eee0]'
                }
              >
                {isCoach && idx >= freshFrom ? (
                  <LivingInkText text={turn.text} speedMs={10} inkColor="#162744" />
                ) : (
                  turn.text
                )}
                {idx === 0 && prompt.contextHint && (
                  <p className="mt-2 border-t border-[#e2d5bd] pt-2 text-sm leading-7 text-[#5c4f3c]">
                    {prompt.contextHint}
                  </p>
                )}
              </div>
            </li>
          );
        })}

        {isLoading && (
          <li className="flex flex-col items-start">
            <div className="rounded-2xl rounded-ss-md border border-[#e2d5bd] bg-[#fbf8f0] px-4 py-3 text-sm text-[#785b30]">
              <span className="animate-pulse">مربی دارد پاسخ شما را می‌خواند…</span>
            </div>
          </li>
        )}
      </ol>

      {coachError && (
        <div role="alert" className="mt-6 rounded-xl border border-rose-300 bg-rose-50 p-4">
          <p className="mb-3 text-sm leading-7 text-rose-900">{COACH_ERROR_TEXT[coachError]}</p>
          <div className="flex flex-wrap gap-2">
            {coachError === 'no_key' || coachError === 'invalid_key' ? (
              <button type="button" onClick={onOpenSettings} className={primaryButton}>
                {coachError === 'no_key' ? 'افزودن کلید Gemini' : 'بررسی کلید Gemini'}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => runCoachTurn(conversation)}
              className={coachError === 'no_key' || coachError === 'invalid_key' ? secondaryButton : primaryButton}
            >
              <RotateCw className="h-4 w-4" />
              <span>دوباره امتحان کنید</span>
            </button>
            <button type="button" onClick={handleContinueWithoutCoach} className={secondaryButton}>
              ادامه بدون مربی
            </button>
          </div>
        </div>
      )}

      {isComplete ? (
        <div className="mt-8">
          <div className="mb-8 rounded-xl border-2 border-[#c9a45c] bg-[#fbf8f0] p-4">
            <p className="mb-1 text-xs font-bold text-[#5c4013]">آنچه در این فصل به آن رسیدیم</p>
            <p className="text-[15px] font-semibold leading-8 text-[#1f1911]">
              {record?.offline || !record?.summary
                ? 'پاسخ شما ذخیره شد. این فصل بدون بازخورد مربی بسته شد.'
                : record.summary}
            </p>
          </div>
          <button type="button" onClick={handleNext} className={primaryButton}>
            <span>{isLastModule ? 'دیدن برنامهٔ نهایی' : `رفتن به فصل ${fa(moduleIndex + 2)}`}</span>
            {isLastModule ? <Check className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          </button>
        </div>
      ) : (
        !coachError && (
          <form onSubmit={handleSend} className="mt-6">
            {!hasApiKey && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c9a45c] bg-[#fbf3df] p-4">
                <p className="min-w-0 flex-1 text-sm leading-7 text-[#4f3c21]">
                  برای گفتگو با مربی کلید Gemini لازم است. کلید خودتان را در تنظیمات وارد کنید یا از مدیر بخواهید برایتان کلید بگذارد.
                </p>
                <button type="button" onClick={onOpenSettings} className={`${primaryButton} py-2`}>
                  افزودن کلید Gemini
                </button>
              </div>
            )}
            <label htmlFor="coach-reply" className="sr-only">پاسخ شما به مربی</label>
            <textarea
              id="coach-reply"
              ref={textareaRef}
              rows={3}
              value={userInput}
              disabled={isLoading}
              onChange={(e) => setUserInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSend();
              }}
              placeholder={hasReplied ? 'پاسخ خود را بنویسید…' : prompt.placeholder}
              className="w-full resize-y rounded-xl border border-[#d5c3aa] bg-[#fbf8f0] p-4 text-base leading-8 text-[#1c2430] outline-none placeholder:text-[#9d7d49]/70 focus:border-[#c9a45c] focus:ring-2 focus:ring-[#c9a45c]/50 disabled:opacity-70"
            />

            {!hasReplied && !isLoading && (
              <div className="mt-3">
                <p className="mb-2 text-xs font-bold text-[#785b30]">نمی‌دانید از کجا شروع کنید؟ یکی را انتخاب کنید:</p>
                <div className="flex flex-wrap gap-2">
                  {reflectionSparks.map((spark) => (
                    <button
                      key={spark}
                      type="button"
                      onClick={() => handleSparkClick(spark)}
                      className="rounded-full border border-[#d5c3aa] bg-[#eee4d0]/80 px-3 py-1.5 text-xs text-[#694e24] transition-colors duration-150 hover:bg-[#e4d7bf] hover:text-[#22180f]"
                    >
                      {spark}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {speechError && (
              <p role="alert" className="mt-3 text-sm text-rose-800">{speechError}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!userInput.trim() || isLoading} className={primaryButton}>
                فرستادن
              </button>
              <button
                type="button"
                onClick={toggleListening}
                disabled={isLoading}
                className={twMerge(
                  secondaryButton,
                  'border border-[#d5c3aa]',
                  isListening && 'animate-pulse border-rose-600 bg-rose-900 text-rose-100 hover:bg-rose-800 hover:text-rose-50'
                )}
              >
                {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                <span>{isListening ? 'توقف ضبط' : 'گفتن با صدا'}</span>
              </button>
              <button type="button" onClick={() => goToPhase('explain')} className={`${secondaryButton} ms-auto`}>
                بازگشت به توضیح
              </button>
            </div>
          </form>
        )
      )}
      <div ref={threadEndRef} />
    </>
  );

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-[#0e1013] font-vazir">
      {/* Top bar: where am I, how far along, how to leave */}
      <header className="shrink-0 border-b border-white/5 bg-[#0e1013]">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={onCloseBook}
            aria-label="بستن کتاب و بازگشت به قفسه"
            title="بستن کتاب"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#d5c3aa] transition-colors hover:bg-white/5 hover:text-[#f2ca50]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#f4eee0]">{book.titleFa}</p>
            <p className="text-xs text-[#d5c3aa]/70">
              فصل {fa(moduleIndex + 1)} از {fa(totalModules)}
            </p>
          </div>
          <button
            type="button"
            onClick={onRestartBook}
            disabled={isLoading}
            aria-label="شروع دوبارهٔ کتاب"
            title="شروع دوبارهٔ کتاب"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#d5c3aa] transition-colors hover:bg-white/5 hover:text-[#f2ca50] disabled:opacity-40"
          >
            <RotateCcw className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={isAudioMuted ? 'خواندن متن با صدا' : 'قطع صدا'}
            aria-pressed={!isAudioMuted}
            title={isAudioMuted ? 'خواندن متن با صدا' : 'قطع صدا'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#d5c3aa] transition-colors hover:bg-white/5 hover:text-[#f2ca50]"
          >
            {isAudioMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5 text-[#f2ca50]" />}
          </button>
        </div>
        <div className="mx-auto flex max-w-2xl gap-1 px-4 pb-3" aria-hidden="true">
          {book.modules.map((m, idx) => (
            <span
              key={m.id}
              className={`h-1 flex-1 rounded-full ${
                idx === moduleIndex ? 'bg-[#f2ca50]' : idx < moduleIndex ? 'bg-[#f2ca50]/50' : 'bg-white/10'
              }`}
            />
          ))}
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
          <article className="rounded-2xl border border-[#523e2b]/40 bg-[#f4eee0] px-5 py-7 text-[#22180f] shadow-[0_20px_50px_rgba(0,0,0,0.6)] sm:px-10 sm:py-10">
            {/* Chapter steps: model, explanation, talk with the coach, summary */}
            <ol className="mb-8 flex items-center gap-2 text-xs">
              {STEPS.map((label, idx) => {
                const isCurrent = idx === activeStep;
                const isPast = idx < activeStep;
                const target = STEP_PHASES[idx];
                return (
                  <li key={label} className="flex flex-1 items-center gap-2 last:flex-none">
                    <button
                      type="button"
                      onClick={() => target && goToPhase(target)}
                      disabled={!target || isCurrent || isLoading}
                      aria-current={isCurrent ? 'step' : undefined}
                      aria-label={label}
                      className={`flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 font-bold transition-colors disabled:cursor-default ${
                        isCurrent ? 'text-[#22180f]' : isPast ? 'text-[#785b30] hover:text-[#22180f]' : 'text-[#a8977c]'
                      }`}
                    >
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full ${
                          isCurrent ? 'bg-[#20140c] text-[#f2ca50]' : isPast ? 'bg-[#d4af37]/35 text-[#3c2f00]' : 'border border-[#d5c3aa]'
                        }`}
                      >
                        {isPast ? <Check className="h-3.5 w-3.5" /> : fa(idx + 1)}
                      </span>
                      <span className={isCurrent ? '' : 'hidden sm:inline'}>{label}</span>
                    </button>
                    {idx < STEPS.length - 1 && <span className="h-px min-w-2 flex-1 bg-[#d5c3aa]" />}
                  </li>
                );
              })}
            </ol>

            {phase === 'read' ? renderRead() : phase === 'explain' ? renderExplain() : renderCoach()}
          </article>
        </div>
      </div>
    </div>
  );
};
