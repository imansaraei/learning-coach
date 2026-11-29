import React, { useState, useEffect, useRef } from 'react';
import {
  BookCurriculum,
  ModuleData,
  DynamicCoachingResult,
  GeneratedModuleContent
} from '../types/curriculum';
import { speechService } from '../services/speechService';
import { generateCoachingResponse } from '../services/geminiService';
import { playPageTurnSound } from '../services/soundService';
import { LivingInkText } from './LivingInkText';
import { twMerge } from 'tailwind-merge';
import { Mic, MicOff, Volume2, VolumeX, ArrowLeft, X, Check } from 'lucide-react';

interface ModuleReaderProps {
  book: BookCurriculum;
  moduleIndex: number;
  userState: Record<string, any>;
  authoredModules?: Record<number, GeneratedModuleContent>;
  onCompleteModuleTurn: (result: DynamicCoachingResult) => void;
  onGoToNextModule: () => void;
  onShowBlueprint: () => void;
  onCloseBook: () => void;
  isAudioMuted: boolean;
  onToggleAudioMute: () => void;
}

type Phase = 'read' | 'write' | 'feedback';

const PHASES: { id: Phase; label: string }[] = [
  { id: 'read', label: 'خواندن' },
  { id: 'write', label: 'نوشتن' },
  { id: 'feedback', label: 'بازخورد' }
];

const fa = (n: number) => n.toLocaleString('fa-IR');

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

// Helper to extract personalized user context for diagram steps
const getUserContextForStep = (
  stepLabel: string,
  userState: Record<string, any>
): string | null => {
  if (!userState || Object.keys(userState).length === 0) return null;

  const normalized = stepLabel.toLowerCase();

  const getVal = (keys: string[]): string | null => {
    for (const key of keys) {
      const val = userState[key];
      if (typeof val === 'string' && val.trim().length > 0) {
        return val.trim();
      }
    }
    return null;
  };

  let matched: string | null = null;

  if (normalized.includes('نشانه') || normalized.includes('cue')) {
    matched = getVal(['specific_cue', 'cue', 'cue_category']);
  } else if (normalized.includes('روتین') || normalized.includes('routine') || normalized.includes('پاسخ رفتاری')) {
    if (normalized.includes('جدید') || normalized.includes('سازنده') || normalized.includes('جایگزین')) {
      matched = getVal(['golden_rule_replacement_routine', 'action', 'new_routine']);
    } else {
      matched = getVal(['undesirable_routine', 'routine', 'target_behavior_box3']);
    }
  } else if (normalized.includes('پاداش') || normalized.includes('reward') || normalized.includes('اشتیاق') || normalized.includes('craving')) {
    matched = getVal(['real_craving_and_reward', 'reward', 'craving']);
  } else if (normalized.includes('هویت') || normalized.includes('identity')) {
    matched = getVal(['target_identity', 'identity']);
  } else if (normalized.includes('نتایج') || normalized.includes('outcomes')) {
    matched = getVal(['current_outcome_focus', 'outcome']);
  } else if (normalized.includes('لنگر') || normalized.includes('عادت فعلی') || normalized.includes('anchor')) {
    matched = getVal(['habit_stacking_rule', 'anchor']);
  } else if (normalized.includes('الحاق') || normalized.includes('عادت جدید') || normalized.includes('۲ دقیقه') || normalized.includes('2 دقیقه')) {
    matched = getVal(['two_minute_version', 'action']);
  } else if (normalized.includes('جعبه ۱') || normalized.includes('جعبه 1') || normalized.includes('عینی') || normalized.includes('بالادست') || normalized.includes('فضای شخصی')) {
    matched = getVal(['upstream_redesign_strategy', 'objective_environment_box1']);
  } else if (normalized.includes('جعبه ۲') || normalized.includes('جعبه 2') || normalized.includes('تفسیر')) {
    matched = getVal(['internal_interpretations_box2']);
  } else if (normalized.includes('جعبه ۳') || normalized.includes('جعبه 3') || normalized.includes('پایین‌دست')) {
    matched = getVal(['target_behavior_box3', 'undesirable_routine']);
  } else if (normalized.includes('سیستم ۱') || normalized.includes('سیستم 1')) {
    matched = getVal(['impulsive_decision_context', 'system1_triggers_and_heuristics']);
  } else if (normalized.includes('سیستم ۲') || normalized.includes('سیستم 2') || normalized.includes('وقفه')) {
    matched = getVal(['system2_interception_protocol']);
  } else if (normalized.includes('منافع بالا') || normalized.includes('گفتگو') || normalized.includes('high stakes')) {
    matched = getVal(['high_stakes_situation']);
  } else if (normalized.includes('انگیزه') || normalized.includes('هدف مشترک')) {
    matched = getVal(['mutual_purpose_definition']);
  } else if (normalized.includes('کنتراست') || normalized.includes('شفاف‌سازی')) {
    matched = getVal(['contrasting_statement_ready']);
  } else if (normalized.includes('همتا') || normalized.includes('پیرامون') || normalized.includes('مربی')) {
    const val = userState['applied_situational_levers'];
    if (Array.isArray(val) && val.length > 0) return val.join('، ');
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  } else if (normalized.includes('والد') || normalized.includes('کودک') || normalized.includes('نفسانی') || normalized.includes('ego')) {
    matched = getVal(['dominant_ego_state']);
  } else if (normalized.includes('وضعیت') || normalized.includes('تله') || normalized.includes('ناخوب') || normalized.includes('position')) {
    matched = getVal(['life_position_trap']);
  } else if (normalized.includes('متقاطع') || normalized.includes('بالغ') || normalized.includes('transaction')) {
    matched = getVal(['crossed_transaction_cure']);
  } else if (normalized.includes('وقفه') || normalized.includes('۱۰ ثانیه') || normalized.includes('10 ثانیه') || normalized.includes('driver')) {
    matched = getVal(['adult_mastery_protocol_48h']);
  } else if (normalized.includes('پایداری') || normalized.includes('حس مثبت') || normalized.includes('متقابل') || normalized.includes('lasting') || normalized.includes('positive') || normalized.includes('reciprocal')) {
    matched = getVal(['target_friend_and_pillar']);
  } else if (normalized.includes('هسته') || normalized.includes('حلقه') || normalized.includes('رانش') || normalized.includes('۵۰ ساعته') || normalized.includes('circle')) {
    matched = getVal(['neglected_inner_circle_friend']);
  } else if (normalized.includes('دوسوگرا') || normalized.includes('نشتی') || normalized.includes('عصبی') || normalized.includes('پوست')) {
    matched = getVal(['ambivalent_relationship_leak']);
  } else if (normalized.includes('آیین') || normalized.includes('۴۸ ساعت') || normalized.includes('آزمون')) {
    matched = getVal(['friendship_micro_ritual_48h']);
  }

  if (!matched) return null;

  const clean = matched.replace(/^["'«]+|["'»]+$/g, '').trim();
  return clean.length > 36 ? `${clean.slice(0, 33)}...` : clean;
};

const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full bg-[#20140c] px-6 py-3 text-sm font-bold text-[#f2ca50] shadow-md transition-[transform,background-color] duration-150 ease-out hover:bg-[#342014] active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100';
const secondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-[#694e24] transition-colors duration-150 hover:bg-[#e9dcc2] hover:text-[#22180f]';

export const ModuleReader: React.FC<ModuleReaderProps> = ({
  book,
  moduleIndex,
  userState,
  authoredModules,
  onCompleteModuleTurn,
  onGoToNextModule,
  onShowBlueprint,
  onCloseBook,
  isAudioMuted,
  onToggleAudioMute,
}) => {
  const currentModule: ModuleData = book.modules[moduleIndex];
  const totalModules = book.modules.length;
  const isLastModule = moduleIndex === totalModules - 1;

  const generatedContent = authoredModules?.[moduleIndex];
  const effectiveLesson = generatedContent
    ? {
        headline: generatedContent.headline,
        concept: generatedContent.concept,
        keyTakeaway: generatedContent.keyTakeaway,
        diagramSteps: generatedContent.diagramSteps?.map((s) => ({
          label: s.label,
          description: s.desc,
        })) || currentModule.staticCoreLesson.diagramSteps,
      }
    : currentModule.staticCoreLesson;

  const effectivePrompt = generatedContent
    ? {
        question: generatedContent.question,
        placeholder: generatedContent.placeholder || currentModule.interactivePrompt.placeholder,
        stateTargetKey: currentModule.interactivePrompt.stateTargetKey,
        contextHint: currentModule.interactivePrompt.contextHint,
      }
    : currentModule.interactivePrompt;

  const targetKey = effectivePrompt.stateTargetKey;
  const initialAnswer = (userState && userState[targetKey]) ? String(userState[targetKey]) : '';

  const [phase, setPhase] = useState<Phase>('read');
  const [userInput, setUserInput] = useState<string>(initialAnswer);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [stopListeningFn, setStopListeningFn] = useState<(() => void) | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [coachingResult, setCoachingResult] = useState<DynamicCoachingResult | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const reflectionSparks = getPreCraftedSparks(book.id, moduleIndex);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lessonSpeech = `${currentModule.title}. ${effectiveLesson.headline} ${effectiveLesson.concept}`;

  const goToPhase = (next: Phase) => {
    setPhase(next);
    scrollRef.current?.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const existingAnswer = (userState && userState[effectivePrompt.stateTargetKey])
      ? String(userState[effectivePrompt.stateTargetKey])
      : '';
    setUserInput(existingAnswer);
    setCoachingResult(null);
    setSubmitError(null);
    goToPhase('read');
    speechService.stop();

    if (!isAudioMuted) {
      speechService.speak(lessonSpeech);
    }

    return () => {
      speechService.stop();
      if (stopListeningFn) stopListeningFn();
    };
  }, [moduleIndex, book.id]);

  const handleToggleAudio = () => {
    if (isAudioMuted) {
      speechService.speak(
        phase === 'feedback' && coachingResult ? coachingResult.coaching_response : lessonSpeech
      );
    } else {
      speechService.stop();
    }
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
        (transcript) => {
          setUserInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        },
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
    setUserInput((prev) => {
      if (!prev) return `در موقعیت من: ${sparkText}، `;
      return `${prev} (تمرکز بر: ${sparkText})`;
    });
    textareaRef.current?.focus();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userInput.trim() || isLoading) return;

    if (isListening && stopListeningFn) {
      stopListeningFn();
      setIsListening(false);
    }

    setIsLoading(true);
    setSpeechError(null);
    setSubmitError(null);

    try {
      const nextModule = book.modules[moduleIndex + 1] || null;
      const result = await generateCoachingResponse(
        book,
        currentModule,
        userInput.trim(),
        userState,
        nextModule
      );

      setCoachingResult(result);
      onCompleteModuleTurn(result);
      goToPhase('feedback');

      if (!isAudioMuted && result.coaching_response) {
        speechService.speak(result.coaching_response);
      }
    } catch (err) {
      console.error('Coaching turn failed:', err);
      setSubmitError('پاسخ ثبت نشد. اتصال اینترنت را بررسی کنید و دوباره بفرستید.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNext = () => {
    playPageTurnSound();
    if (isLastModule) onShowBlueprint();
    else onGoToNextModule();
  };

  const canOpenPhase = (id: Phase) =>
    !isLoading && (id !== 'feedback' || Boolean(coachingResult));

  // ---------------------------------------------------------------------------
  // Step 1: read the one idea of this chapter
  // ---------------------------------------------------------------------------
  const renderRead = () => (
    <>
      <p className="mb-2 text-xs font-bold text-[#785b30]">
        فصل {fa(moduleIndex + 1)} · حدود {fa(currentModule.estimatedMinutes)} دقیقه
      </p>
      <h1 className="mb-6 font-garamond text-2xl font-extrabold leading-snug text-[#22180f] sm:text-3xl">
        {currentModule.title}
      </h1>

      <p className="mb-8 border-s-4 border-[#c9a45c] ps-4 text-lg font-bold leading-9 text-[#2a1d0f] sm:text-xl sm:leading-10">
        {effectiveLesson.headline}
      </p>

      {effectiveLesson.diagramSteps && effectiveLesson.diagramSteps.length > 0 && (
        <section className="mb-8" aria-labelledby="model-heading">
          <h2 id="model-heading" className="mb-3 text-sm font-bold text-[#694e24]">
            مدل این فصل در {fa(effectiveLesson.diagramSteps.length)} قدم
          </h2>
          <ol className="space-y-2">
            {effectiveLesson.diagramSteps.map((step, idx) => {
              const userAnnotation = getUserContextForStep(step.label, userState);
              return (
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
                    {userAnnotation && (
                      <p className="mt-1.5 inline-block rounded-md bg-[#efe3c8] px-2 py-0.5 text-xs font-semibold text-[#1c2430]">
                        در زندگی شما: «{userAnnotation}»
                      </p>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <details className="group mb-10 rounded-xl border border-[#e2d5bd] bg-[#fbf8f0]/60">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-bold text-[#785b30] hover:text-[#22180f] [&::-webkit-details-marker]:hidden">
          <span>توضیح کامل این فصل</span>
          <span aria-hidden="true" className="text-lg leading-none transition-transform group-open:rotate-45">+</span>
        </summary>
        <div className="px-4 pb-4">
          <p className="whitespace-pre-line text-[15px] leading-8 text-[#2c2a26]">
            {effectiveLesson.concept}
          </p>
          {effectiveLesson.keyTakeaway && (
            <p className="mt-4 text-sm font-bold leading-7 text-[#4f3c21]">
              نکتهٔ کلیدی: {effectiveLesson.keyTakeaway}
            </p>
          )}
        </div>
      </details>

      <button type="button" onClick={() => goToPhase('write')} className={`${primaryButton} w-full sm:w-auto`}>
        <span>رفتن به تمرین</span>
        <ArrowLeft className="h-4 w-4" />
      </button>
    </>
  );

  // ---------------------------------------------------------------------------
  // Step 2: answer one question about your own life
  // ---------------------------------------------------------------------------
  const renderWrite = () => (
    <form onSubmit={handleSubmit}>
      <p className="mb-2 text-xs font-bold text-[#785b30]">تمرین فصل {fa(moduleIndex + 1)}</p>
      <label htmlFor="chapter-answer" className="mb-3 block text-lg font-bold leading-9 text-[#1c2430] sm:text-xl sm:leading-10">
        {effectivePrompt.question}
      </label>
      {effectivePrompt.contextHint && (
        <p className="mb-6 text-sm leading-7 text-[#5c4f3c]">{effectivePrompt.contextHint}</p>
      )}

      <textarea
        id="chapter-answer"
        ref={textareaRef}
        rows={5}
        value={userInput}
        disabled={isLoading}
        onChange={(e) => setUserInput(e.target.value)}
        placeholder={effectivePrompt.placeholder}
        className="w-full resize-y rounded-xl border border-[#d5c3aa] bg-[#fbf8f0] p-4 text-base leading-8 text-[#1c2430] outline-none placeholder:text-[#9d7d49]/70 focus:border-[#c9a45c] focus:ring-2 focus:ring-[#c9a45c]/50 disabled:opacity-70"
      />

      {!isLoading && (
        <div className="mt-4">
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

      {(speechError || submitError) && (
        <p role="alert" className="mt-3 text-sm text-rose-800">{submitError || speechError}</p>
      )}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!userInput.trim() || isLoading} className={primaryButton}>
          {isLoading ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[16px]">progress_activity</span>
              <span>در حال نوشتن بازخورد…</span>
            </>
          ) : (
            <span>ثبت پاسخ</span>
          )}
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
        <button type="button" onClick={() => goToPhase('read')} className={`${secondaryButton} ms-auto`}>
          بازگشت به درس
        </button>
      </div>
    </form>
  );

  // ---------------------------------------------------------------------------
  // Step 3: the coach answers, then move on
  // ---------------------------------------------------------------------------
  const renderFeedback = () =>
    coachingResult && (
      <>
        <p className="mb-2 text-xs font-bold text-[#785b30]">پاسخ شما</p>
        <blockquote className="mb-8 rounded-xl bg-[#efe6d2] p-4 text-sm leading-7 text-[#4f4639]">
          {userInput}
        </blockquote>

        <h1 className="mb-3 text-lg font-bold text-[#22180f]">بازخورد مربی</h1>
        <div className="mb-8 text-base leading-8 text-[#162744]">
          <LivingInkText text={coachingResult.coaching_response} speedMs={12} inkColor="#162744" />
        </div>

        {coachingResult.next_question && (
          <div className="mb-10 rounded-xl border border-dashed border-[#c9a45c] p-4">
            <p className="mb-1 text-xs font-bold text-[#785b30]">برای فکر کردن تا فصل بعد</p>
            <p className="text-sm leading-7 text-[#2a1d0f]">{coachingResult.next_question}</p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={handleNext} className={primaryButton}>
            <span>{isLastModule ? 'دیدن برنامهٔ نهایی' : `رفتن به فصل ${fa(moduleIndex + 2)}`}</span>
            {isLastModule ? <Check className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => {
              setCoachingResult(null);
              goToPhase('write');
            }}
            className={secondaryButton}
          >
            ویرایش پاسخ
          </button>
        </div>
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
            {/* Chapter steps: read, write, feedback */}
            <ol className="mb-8 flex items-center gap-2 text-xs">
              {PHASES.map((p, idx) => {
                const isCurrent = p.id === phase;
                const isPast = PHASES.findIndex((x) => x.id === phase) > idx;
                return (
                  <li key={p.id} className="flex flex-1 items-center gap-2 last:flex-none">
                    <button
                      type="button"
                      onClick={() => goToPhase(p.id)}
                      disabled={!canOpenPhase(p.id) || isCurrent}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={`flex items-center gap-1.5 rounded-full py-1 font-bold transition-colors disabled:cursor-default ${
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
                      <span>{p.label}</span>
                    </button>
                    {idx < PHASES.length - 1 && <span className="h-px flex-1 bg-[#d5c3aa]" />}
                  </li>
                );
              })}
            </ol>

            {phase === 'read' && renderRead()}
            {phase === 'write' && renderWrite()}
            {phase === 'feedback' && renderFeedback()}
          </article>
        </div>
      </div>
    </div>
  );
};
