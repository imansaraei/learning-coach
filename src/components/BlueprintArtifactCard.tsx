import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { BookCurriculum } from '../types/curriculum';
import { X, Check, Copy, Printer, RotateCcw } from 'lucide-react';

interface BlueprintArtifactCardProps {
  book: BookCurriculum;
  userState: Record<string, any>;
  onBackToBooks: () => void;
  onRestartBook: () => void;
}

const fa = (n: number) => n.toLocaleString('fa-IR');

const primaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full bg-[#20140c] px-6 py-3 text-sm font-bold text-[#f2ca50] shadow-md transition-[transform,background-color] duration-150 ease-out hover:bg-[#342014] active:scale-[0.97]';
const secondaryButton =
  'inline-flex items-center justify-center gap-2 rounded-full border border-[#d5c3aa] px-4 py-3 text-sm font-bold text-[#694e24] transition-colors duration-150 hover:bg-[#e9dcc2] hover:text-[#22180f]';

export const BlueprintArtifactCard: React.FC<BlueprintArtifactCardProps> = ({
  book,
  userState,
  onBackToBooks,
  onRestartBook,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    confetti({
      particleCount: 90,
      spread: 75,
      origin: { y: 0.55 },
      colors: ['#F2CA50', '#D4AF37', '#B7D1F2', '#DEC1B1', '#FFFFFF']
    });
  }, []);

  const deriveBlueprintContent = () => {
    switch (book.id) {
      case 'situated':
        return {
          oldPattern:
            userState.target_behavior_box3 ||
            'جنگ فرسایشی با نیروی اراده در پایین‌دست و تسلیم شدن مکرر در برابر وسوسه در جعبه ۳',
          newSystem:
            userState.upstream_redesign_strategy ||
            'مهندسی بالادست در جعبه ۱ (ایجاد مانع فیزیکی غیرقابل برگشت و حذف اصطکاک رفتارهای خوب)',
          experiment48h:
            userState.objective_environment_box1 ||
            'تغییر فیزیکی موقعیت در جعبه ۱ و قطع دسترسی به محرک ظرف ۴۸ ساعت آینده بدون اتکا به اراده',
          keyRules: [
            'رفتار در جعبه ۳ انتخاب اراده نیست؛ حاصل معماری فیزیکی جعبه ۱ است.',
            `اهرم اجتماعی فعال‌شده: ${userState.applied_situational_levers?.[0] || 'پاسخگویی به شریک تعهد'}`,
            'هرگز تعهد به اراده ندهید؛ تعهد به چیدمان فیزیکی و اهرم همتایان بدهید.'
          ]
        };

      case 'power-of-habit':
        return {
          oldPattern: `اجرای روتین خودکار "${userState.undesirable_routine || 'رفتار مخرب'}" در پاسخ به نشانه بدون توجه به پاداش واقعی`,
          newSystem:
            userState.golden_rule_replacement_routine ||
            `حفظ نشانه (${userState.specific_cue || 'نشانه شناسایی‌شده'}) و جایگزینی روتین سالم برای دریافت پاداش "${userState.real_craving_and_reward || 'تسکین و آرامش'}"`,
          experiment48h:
            'اجرای روتین طلایی جایگزین در لحظه وقوع نشانه مشخص در دو روز آینده با ثبت فوری در چک‌لیست',
          keyRules: [
            'عادت‌ها ریشه‌کن نمی‌شوند؛ فقط روتین میانی بازنویسی می‌شود.',
            `اشتیاق عصبی (Craving) شناسایی‌شده: ${userState.real_craving_and_reward || 'آرامش و وقفه شناختی'}`,
            'قانون طلایی: نشانه ثابت + پاداش ثابت + روتین نوین.'
          ]
        };

      case 'atomic-habits':
        return {
          oldPattern: `تمرکز سطحی بر نتایج موقت (${userState.current_outcome_focus || 'کارهای پراکنده و سنگین'}) بدون تغییر هویت درونی`,
          newSystem: `هویت‌محوری: "${userState.target_identity || 'انسان منضبط و یادگیرنده'}" با لنگر انداختن (${userState.habit_stacking_rule || 'انباشت عادات'}) و نسخه ۲ دقیقه‌ای (${userState.two_minute_version || 'نسخه اتمی'})`,
          experiment48h: `اجرای ۲ روز متوالی نسخه ۲ دقیقه‌ای بلافاصله پس از لنگر عادتی با نشانه آشکار (${userState.law_environment_design || 'نشانه محیطی'})`,
          keyRules: [
            'هر بار اجرای نسخه ۲ دقیقه‌ای، یک رأی مثبت به نفع هویت جدید است.',
            'عادت باید قبل از بزرگ شدن، آسان و خودکار شود.',
            'سیستم‌ها تعیین‌کننده برندگان هستند، نه اهداف.'
          ]
        };

      case 'thinking-fast-slow':
        return {
          oldPattern: `تصمیم‌گیری تکانه‌ای و شتاب‌زده بر پایه ادراکات سریع سیستم ۱ در موقعیت (${userState.impulsive_decision_context || 'تنش کاری یا شخصی'})`,
          newSystem: `پروتکل فعال‌سازی سیستم ۲: رصد نقاط کور (${userState.wysiati_blindspots || 'شواهد مفقوده WYSIATI'}) و مهار سوگیری (${userState.system1_triggers_and_heuristics || 'خطای شناختی'})`,
          experiment48h:
            userState.system2_interception_protocol ||
            'اجرای قانون وقفه فیزیکی ۱۰ دقیقه‌ای و چک‌لیست معکوس پیش از هرگونه پاسخ در موقعیت‌های پرریسک',
          keyRules: [
            'آنچه می‌بینید تمام واقعیت نیست (WYSIATI).',
            'سیستم ۱ شهودی و بدون راستی‌آزمایی است؛ ترمز سیستم ۲ را با پروتکل فعال کنید.',
            'خطاهای شناختی را نمی‌توان حس کرد؛ باید با خط‌کش بیرونی اندازه گرفت.'
          ]
        };

      case 'crucial-conversations':
        return {
          oldPattern: `پناه بردن به لاک سکوت، پنهان‌کاری یا پرخاشگری تهاجمی در شرایط پرفشار (${userState.high_stakes_situation || 'گفتگوی حیاتی معوق'})`,
          newSystem: `آغاز با انگیزه قلبی (${userState.mutual_purpose_definition || 'هدف مشترک'}) + ایجاد امنیت با بیانیه کنتراست (${userState.contrasting_statement_ready || 'رفع سوءتفاهم'})`,
          experiment48h:
            userState.silence_or_violence_pattern ||
            'برگزاری گفتگوی حیاتی در زمان و مکان معین با شروع از حقایق عینی (STATE) ظرف ۴۸ ساعت آینده',
          keyRules: [
            'امنیت روان‌شناختی پیش‌شرط شنیده شدن محتواست.',
            'تکنیک کنتراست سوءتفاهم را قبل از دفاعی شدن طرف مقابل خنثی می‌کند.',
            'با فکت‌های غیرقابل انکار شروع کنید، نه با برداشت‌ها و قضاوت‌های درونی.'
          ]
        };

      case 'creative-confidence':
        return {
          oldPattern: `فلج کمال‌گرایی و خودسانسوری به دلیل هراس از قضاوت (${userState.creative_fear_or_perfectionism || 'ایده مسکوت مانده به خاطر ترس از شکست'})`,
          newSystem: `تسلط هدایت‌شده (${userState.micro_courage_step || 'پرش‌های خرد با ریسک صفر'}) و تفکر با دست‌ها از طریق پیش‌نمونه سریع ۶۰ دقیقه‌ای (${userState.rapid_prototype_idea || 'ماک‌آپ خشن و ارزان'})`,
          experiment48h:
            userState.bias_toward_action_48h ||
            'ارائه پیش‌نمونه ملموس به حداقل یک مخاطب واقعی در ۴۸ ساعت آینده و دریافت ۳ بازخورد اصلاحی',
          keyRules: [
            'خلاقیت عضله است نه نبوغ ژنتیکی؛ ترس از قضاوت با مواجهه تدریجی درمان می‌شود.',
            'یک پیش‌نمونه خشن و سریع، ارزش هزاران ساعت جلسه و خیال‌پردازی در ذهن را دارد.',
            'سوگیری به سمت اقدام (Bias toward Action): به جای فکر کردن، بسازید و آزمایش کنید.'
          ]
        };

      case 'im-ok-youre-ok':
        return {
          oldPattern: `ربوده شدن کنترل رفتار توسط نوارهای والد سرزنش‌گر یا ترس‌های کودک (${userState.dominant_ego_state || 'واکنش‌های دفاعی یا تهاجمی'}) و سقوط در تله ${userState.life_position_trap || 'من ناخوبم یا تو ناخوبی'}`,
          newSystem: `پاک‌سازی بالغ و قطع تراکنش‌های متقاطع با پاسخ بالغانه (${userState.crossed_transaction_cure || 'کلام آرام، فکت‌محور و بدون سرزنش'}) و استقرار دائمی در موضع «من خوبم - تو خوبی»`,
          experiment48h:
            userState.adult_mastery_protocol_48h ||
            'اجرای پروتکل وقفه ۱۰ ثانیه‌ای در مواجهه با اولین موقعیت تحریک‌آمیز ظرف ۴۸ ساعت آینده و پاسخ دادن از جایگاه بالغ',
          keyRules: [
            'شما نوار والد یا واکنش‌های کودک خود نیستید؛ بالغ شما می‌تواند سکان را تحویل بگیرد.',
            '«من خوبم - تو خوبی» یک وضعیت غریزی نیست؛ یک تصمیم هوشیارانه بر پایه اراده بالغ است.',
            'هر تراکنش متقاطع و هر بازی روانی در برابر پاسخ آرام، فکت‌محور و بالغانه متوقف می‌شود.'
          ]
        };

      case 'friendship':
        return {
          oldPattern: `فرسایش خاموش پیوندهای هسته مرکزی (${userState.neglected_inner_circle_friend || userState.target_friend_and_pillar || 'دوستان صمیمی به حاشیه رانده‌شده'}) و نشت انرژی عصبی در روابط دوسوگرا و پرنوسان (${userState.ambivalent_relationship_leak || 'روابط یک‌طرفه و فرساینده'})`,
          newSystem: `معماری آگاهانه حلقه ۵ نفره صمیمیت، تقویت سه ستون پایداری، حس مثبت و عمل متقابل (${userState.target_friend_and_pillar || 'پیوند هسته درونی'}) و مرزبندی قاطع در برابر نشتی‌های عاطفی`,
          experiment48h:
            userState.friendship_micro_ritual_48h ||
            'اجرای میکرو-آیین ارتباطی کم‌اصطکاک (پیام صوتی بی‌مقدمه یا قرار گفتگوی بدون گوشی) با دوست هسته مرکزی ظرف ۴۸ ساعت آینده',
          keyRules: [
            'بقای صمیمی‌ترین‌ها: دوستی یک زیرساخت بیولوژیک حیاتی برای سلامت سلولی و طول عمر است، نه یک تفریح فرعی.',
            'صمیمیت در ذهن زنده نمی‌ماند؛ حفظ جایگاه حلقه ۵ نفره نیازمند سرمایه‌گذاری زمانی مرئی در تقویم است.',
            'روابط دوسوگرا و غیرقابل‌پیش‌بینی، فشار عصبی بیشتری از روابط منفی ایجاد می‌کنند؛ انرژی خود را از آن‌ها بازپس بگیرید.'
          ]
        };

      default:
        return {
          oldPattern: 'الگوی واکنشی گذشته',
          newSystem: 'سیستم بازطراحی‌شده نوین بر پایه مدل‌های ذهنی',
          experiment48h: 'آزمایش عملیاتی در دو روز آینده',
          keyRules: ['تمرکز بر ساختار به جای اراده', 'بازخورد سریع', 'تکرار پایدار']
        };
    }
  };

  const blueprint = deriveBlueprintContent();

  const handleCopyText = () => {
    const text = `
برنامهٔ تغییر من: ${book.titleFa}
مدل: ${book.frameworkNameFa}
----------------------------------------
کار ۴۸ ساعت آینده:
${blueprint.experiment48h}

قبل:
${blueprint.oldPattern}

بعد:
${blueprint.newSystem}

قاعده‌هایی که یادم می‌ماند:
${blueprint.keyRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}
    `.trim();

    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  const handleRestart = () => {
    if (window.confirm('همهٔ پاسخ‌های این کتاب پاک می‌شود و از فصل ۱ شروع می‌کنید. ادامه می‌دهید؟')) {
      onRestartBook();
    }
  };

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-[#0e1013] font-vazir print:h-auto print:bg-white">
      <header className="shrink-0 border-b border-white/5 bg-[#0e1013] print:hidden">
        <div className="mx-auto flex h-14 max-w-2xl items-center gap-3 px-4">
          <button
            type="button"
            onClick={onBackToBooks}
            aria-label="بستن کتاب و بازگشت به قفسه"
            title="بستن کتاب"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#d5c3aa] transition-colors hover:bg-white/5 hover:text-[#f2ca50]"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-[#f4eee0]">{book.titleFa}</p>
            <p className="text-xs text-[#d5c3aa]/70">کتاب تمام شد · برنامهٔ نهایی</p>
          </div>
        </div>
        <div className="mx-auto flex max-w-2xl gap-1 px-4 pb-3" aria-hidden="true">
          {book.modules.map((m) => (
            <span key={m.id} className="h-1 flex-1 rounded-full bg-[#f2ca50]/50" />
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-y-auto print:overflow-visible">
        <div className="mx-auto max-w-2xl px-4 py-6 sm:py-10">
          <article className="rounded-2xl border border-[#523e2b]/40 bg-[#f4eee0] px-5 py-7 text-[#22180f] shadow-[0_20px_50px_rgba(0,0,0,0.6)] sm:px-10 sm:py-10 print:shadow-none">
            {/* 1. The one thing to do next */}
            <p className="mb-2 text-xs font-bold text-[#785b30]">برنامهٔ شما برای ۴۸ ساعت آینده</p>
            <h1 className="mb-8 border-s-4 border-[#c9a45c] ps-4 text-lg font-bold leading-9 text-[#2a1d0f] sm:text-xl sm:leading-10">
              {blueprint.experiment48h}
            </h1>

            {/* 2. Before and after */}
            <section className="mb-8" aria-labelledby="change-heading">
              <h2 id="change-heading" className="mb-3 text-sm font-bold text-[#694e24]">
                چه چیزی تغییر می‌کند
              </h2>
              <div className="space-y-2">
                <div className="rounded-xl border border-[#e2d5bd] bg-[#ede2cb]/70 p-4">
                  <p className="mb-1 text-xs font-bold text-rose-900">قبل</p>
                  <p className="text-sm leading-7 text-[#4f4639]">{blueprint.oldPattern}</p>
                </div>
                <div className="rounded-xl border-2 border-[#c9a45c] bg-[#fbf8f0] p-4">
                  <p className="mb-1 text-xs font-bold text-[#5c4013]">بعد</p>
                  <p className="text-sm font-semibold leading-7 text-[#1f1911]">{blueprint.newSystem}</p>
                </div>
              </div>
            </section>

            {/* 3. Rules to remember */}
            <section className="mb-10" aria-labelledby="rules-heading">
              <h2 id="rules-heading" className="mb-3 text-sm font-bold text-[#694e24]">
                {fa(blueprint.keyRules.length)} قاعده برای یادآوری
              </h2>
              <ol className="space-y-2">
                {blueprint.keyRules.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#d4af37]/35 text-xs font-bold text-[#3c2f00]">
                      {fa(idx + 1)}
                    </span>
                    <p className="text-sm leading-7 text-[#2b241c]">{rule}</p>
                  </li>
                ))}
              </ol>
            </section>

            <div className="flex flex-wrap items-center gap-3 print:hidden">
              <button type="button" onClick={handleCopyText} className={primaryButton}>
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span aria-live="polite">{copied ? 'برنامه کپی شد' : 'کپی برنامه'}</span>
              </button>
              <button type="button" onClick={() => window.print()} className={secondaryButton}>
                <Printer className="h-4 w-4" />
                <span>چاپ یا ذخیرهٔ PDF</span>
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="ms-auto inline-flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-[#7d6542] transition-colors hover:bg-[#e9dcc2] hover:text-[#22180f]"
              >
                <RotateCcw className="h-4 w-4" />
                <span>شروع دوبارهٔ کتاب</span>
              </button>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
};
