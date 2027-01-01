import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { toast } from "sonner";
import {
  LuChevronLeft as ChevronLeft,
  LuChevronRight as ChevronRight,
  LuCircleCheck as CircleCheck,
  LuLoaderCircle as LoaderCircle,
  LuMinus as Minus,
  LuPause as Pause,
  LuPlay as Play,
  LuQuote as Quote,
  LuSend as Send,
  LuThumbsDown as ThumbsDown,
  LuThumbsUp as ThumbsUp,
  LuX as X,
} from "react-icons/lu";
import { submitFeedback, type FeedbackRating } from "../insights";
import { useFocusTrap } from "../hooks/useFocusTrap";
import type { Language, PublicReview } from "../types";

const options = [
  { value: "better", Icon: ThumbsUp, ar: "أعجبتني", en: "Liked it" },
  { value: "same", Icon: Minus, ar: "جيدة", en: "Okay" },
  { value: "worse", Icon: ThumbsDown, ar: "تحتاج تحسين", en: "Needs work" },
] as const;

const MARQUEE_SPEED_PX_PER_SEC = 34;

function isLongReview(comment: string): boolean {
  const trimmed = comment.trim();
  return trimmed.length > 125 || trimmed.split(/\r?\n/).length > 3;
}

export function FeedbackSection({ language, reviews = [] }: { language: Language; reviews?: PublicReview[] }) {
  const [rating, setRating] = useState<FeedbackRating | "">("");
  const [comment, setComment] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [allowPublicReview, setAllowPublicReview] = useState(true);
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [activeReview, setActiveReview] = useState<PublicReview | null>(null);
  const ar = language === "ar";

  const marqueeRef = useRef<HTMLDivElement>(null);
  const reviewModalRef = useRef<HTMLDivElement>(null);
  useFocusTrap(Boolean(activeReview), reviewModalRef);
  const posRef = useRef(0);
  const pausedRef = useRef(false);
  const userPausedRef = useRef(false);
  userPausedRef.current = userPaused;
  const resumeTimerRef = useRef<number | null>(null);
  const autoTickingRef = useRef(false);
  const dragStateRef = useRef<{ active: boolean; startX: number; startScroll: number; pointerId: number }>({
    active: false,
    startX: 0,
    startScroll: 0,
    pointerId: -1,
  });

  const canMarquee = reviews.length >= 2;

  // Build two identical loop halves so the marquee & manual swipe wrap seamlessly
  const marqueeItems = useMemo(() => {
    if (!canMarquee) return reviews.map((review, index) => ({ review, key: review._id, duplicate: index > 0 && false }));
    const minHalfCount = Math.max(4, reviews.length);
    const repeatCount = Math.ceil(minHalfCount / reviews.length);
    const half: PublicReview[] = [];
    for (let r = 0; r < repeatCount; r += 1) {
      for (const item of reviews) half.push(item);
    }
    return [
      ...half.map((review, idx) => ({ review, key: `a-${idx}-${review._id}`, duplicate: idx >= reviews.length })),
      ...half.map((review, idx) => ({ review, key: `b-${idx}-${review._id}`, duplicate: true })),
    ];
  }, [reviews, canMarquee]);

  const scheduleResume = (delayMs = 1300) => {
    if (userPausedRef.current) return;
    if (resumeTimerRef.current !== null) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      if (!userPausedRef.current) pausedRef.current = false;
      resumeTimerRef.current = null;
    }, delayMs);
  };

  const pauseMarquee = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    pausedRef.current = true;
  };

  const toggleUserPause = () => {
    setUserPaused((cur) => {
      const next = !cur;
      userPausedRef.current = next;
      if (next) pauseMarquee();
      else pausedRef.current = false;
      return next;
    });
  };

  useEffect(() => {
    if (!canMarquee) return;
    const el = marqueeRef.current;
    if (!el) return;

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const halfWidth = () => el.scrollWidth / 2;

    // Start RTL marquee at the midpoint so drifting rightwards never hits 0 on frame 1
    const initialHalf = halfWidth();
    if (ar && initialHalf > 0 && el.scrollLeft === 0) {
      el.scrollLeft = initialHalf;
    }
    posRef.current = el.scrollLeft;

    if (reducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!pausedRef.current && !userPausedRef.current && !dragStateRef.current.active) {
        const half = halfWidth();
        if (half > 0) {
          const direction = ar ? -1 : 1;
          posRef.current += MARQUEE_SPEED_PX_PER_SEC * dt * direction;
          if (posRef.current >= half) posRef.current -= half;
          else if (posRef.current < 0) posRef.current += half;

          autoTickingRef.current = true;
          el.scrollLeft = posRef.current;
          autoTickingRef.current = false;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };
  }, [canMarquee, ar, marqueeItems.length]);

  const handleMarqueeScroll = () => {
    if (!canMarquee || autoTickingRef.current) return;
    const el = marqueeRef.current;
    if (!el) return;
    const half = el.scrollWidth / 2;
    if (half > 0) {
      if (el.scrollLeft >= half) {
        autoTickingRef.current = true;
        el.scrollLeft -= half;
        autoTickingRef.current = false;
      } else if (el.scrollLeft <= 1) {
        autoTickingRef.current = true;
        el.scrollLeft += half;
        autoTickingRef.current = false;
      }
    }
    posRef.current = el.scrollLeft;
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canMarquee || event.pointerType !== "mouse" || event.button !== 0) return;
    const el = marqueeRef.current;
    if (!el) return;
    pauseMarquee();
    dragStateRef.current = {
      active: true,
      startX: event.clientX,
      startScroll: el.scrollLeft,
      pointerId: event.pointerId,
    };
    setIsDragging(true);
    try {
      el.setPointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    const el = marqueeRef.current;
    if (!el) return;
    const dx = event.clientX - dragStateRef.current.startX;
    el.scrollLeft = dragStateRef.current.startScroll - dx;
    posRef.current = el.scrollLeft;
  };

  const endMouseDrag = () => {
    if (!dragStateRef.current.active) return;
    const el = marqueeRef.current;
    if (el && dragStateRef.current.pointerId >= 0) {
      try {
        if (el.hasPointerCapture(dragStateRef.current.pointerId)) {
          el.releasePointerCapture(dragStateRef.current.pointerId);
        }
      } catch {
        // Ignore
      }
    }
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = -1;
    setIsDragging(false);
    scheduleResume(1200);
  };

  const nudgeMarquee = (direction: -1 | 1) => {
    const el = marqueeRef.current;
    if (!el) return;
    pauseMarquee();
    const cardStep = Math.min(340, Math.max(260, el.clientWidth * 0.72));
    el.scrollBy({ left: direction * cardStep, behavior: "smooth" });
    scheduleResume(1800);
  };

  useEffect(() => {
    if (!activeReview) return;
    pauseMarquee();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setActiveReview(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      scheduleResume(350);
    };
  }, [activeReview]);

  const reviewLabel = (value: PublicReview["rating"]) => {
    const match = options.find((opt) => opt.value === value);
    return match ? (ar ? match.ar : match.en) : "";
  };

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating || pending) return;
    setError("");

    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      const msg = ar
        ? "أنت غير متصل بالإنترنت حاليًا — يرجى المحاولة عند عودة الاتصال."
        : "You’re currently offline — please try again once connected.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const trimmedPhone = contactPhone.trim();
    if (trimmedPhone) {
      const digitsOnly = trimmedPhone.replace(/[^\d]/g, "");
      if (!/^[\d+\-\s()]+$/.test(trimmedPhone) || digitsOnly.length < 6 || digitsOnly.length > 20) {
        setError(ar ? "يرجى إدخال رقم هاتف صحيح أو تركه فارغًا." : "Please enter a valid phone number or leave it blank.");
        return;
      }
    }

    setPending(true);
    try {
      await submitFeedback(rating, language, comment, {
        name: contactName,
        phone: trimmedPhone,
      }, allowPublicReview && Boolean(comment.trim()));
      setSubmitted(true);
      toast.success(ar ? "شكرًا لك! تم إرسال رأيك بنجاح." : "Thank you! Your feedback has been sent.");
    } catch {
      const msg = ar ? "تعذر إرسال رأيك. حاول مرة أخرى." : "Could not send your feedback. Please try again.";
      setError(msg);
      toast.error(msg);
    } finally {
      setPending(false);
    }
  }

  return <>
    {reviews.length > 0 && (
      <section className="guest-stories" aria-labelledby="guest-stories-title">
        <div className="guest-stories-head">
          <div>
            <span>{ar ? "تجارب حقيقية" : "Guest stories"}</span>
            <h2 id="guest-stories-title">{ar ? "آراء عملائنا" : "What our guests say"}</h2>
          </div>
          {canMarquee && (
            <div className="guest-stories-controls" aria-label={ar ? "التنقل بين آراء العملاء" : "Browse guest reviews"}>
              <button
                type="button"
                className={`guest-stories-nav guest-stories-pause${userPaused ? " is-paused" : ""}`}
                aria-pressed={userPaused}
                onClick={toggleUserPause}
                aria-label={
                  userPaused
                    ? (ar ? "تشغيل حركة آراء العملاء" : "Resume guest reviews motion")
                    : (ar ? "إيقاف حركة آراء العملاء" : "Pause guest reviews motion")
                }
                title={userPaused ? (ar ? "تشغيل" : "Play") : (ar ? "إيقاف مؤقت" : "Pause")}
              >
                {userPaused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="guest-stories-nav"
                onClick={() => nudgeMarquee(ar ? 1 : -1)}
                aria-label={ar ? "الرأي السابق" : "Previous review"}
              >
                {ar ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="guest-stories-nav"
                onClick={() => nudgeMarquee(ar ? -1 : 1)}
                aria-label={ar ? "الرأي التالي" : "Next review"}
              >
                {ar ? <ChevronLeft aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>

        <div
          ref={marqueeRef}
          dir="ltr"
          className={`guest-stories-marquee${canMarquee ? " is-infinite" : " is-single"}${isDragging ? " is-dragging" : ""}`}
          role="region"
          aria-label={ar ? "شريط آراء العملاء القابل للسحب" : "Swipeable customer reviews"}
          onScroll={handleMarqueeScroll}
          onMouseEnter={pauseMarquee}
          onMouseLeave={() => {
            if (!dragStateRef.current.active) scheduleResume(250);
          }}
          onTouchStart={pauseMarquee}
          onTouchEnd={() => scheduleResume(1400)}
          onTouchCancel={() => scheduleResume(1400)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endMouseDrag}
          onPointerCancel={endMouseDrag}
          onFocus={pauseMarquee}
          onBlur={() => scheduleResume(400)}
        >
          <div className="guest-stories-track">
            {marqueeItems.map(({ review, key, duplicate }) => (
              <article
                className="guest-story-card"
                key={key}
                dir={ar ? "rtl" : "ltr"}
                aria-hidden={duplicate || undefined}
              >
                <div className="guest-story-top">
                  <span className={`guest-story-rating tone-${review.rating}`}>{reviewLabel(review.rating)}</span>
                  <Quote className="guest-story-quote" aria-hidden="true" />
                </div>
                <div className="guest-story-body">
                  <p className="guest-story-text">{review.comment}</p>
                  {isLongReview(review.comment) && (
                    <button
                      type="button"
                      className="guest-story-more"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={() => setActiveReview(review)}
                    >
                      {ar ? "اقرأ المزيد" : "Read more"}
                    </button>
                  )}
                </div>
                <div className="guest-story-foot">
                  <strong title={review.name || undefined}>{review.name || (ar ? "ضيف كريم" : "Valued guest")}</strong>
                  {review.createdAt && (
                    <small>
                      {new Date(review.createdAt).toLocaleDateString(ar ? "ar-EG" : "en-US", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </small>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>

        {activeReview && (
          <div
            className="guest-story-modal-overlay"
            role="presentation"
            onMouseDown={() => setActiveReview(null)}
          >
            <div
              ref={reviewModalRef}
              tabIndex={-1}
              className="guest-story-modal"
              role="dialog"
              aria-modal="true"
              aria-label={ar ? "نص التقييم الكامل" : "Full customer review"}
              dir={ar ? "rtl" : "ltr"}
              onMouseDown={(event) => event.stopPropagation()}
            >
              <div className="guest-story-top">
                <span className={`guest-story-rating tone-${activeReview.rating}`}>{reviewLabel(activeReview.rating)}</span>
                <button
                  type="button"
                  className="guest-story-modal-close"
                  onClick={() => setActiveReview(null)}
                  aria-label={ar ? "إغلاق" : "Close"}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <p className="guest-story-modal-text">{activeReview.comment}</p>
              <div className="guest-story-foot">
                <strong>{activeReview.name || (ar ? "ضيف كريم" : "Valued guest")}</strong>
                {activeReview.createdAt && (
                  <small>
                    {new Date(activeReview.createdAt).toLocaleDateString(ar ? "ar-EG" : "en-US", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </small>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    )}
    <section id="feedback" className="feedback-section" aria-labelledby="feedback-title">
    <div className="feedback-intro">
      <span>{ar ? "رأيك يهمنا" : "Your opinion matters"}</span>
      <h2 id="feedback-title">{ar ? "هل أعجبتك تجربة المنيو الإلكتروني؟" : "Did you enjoy the experience of this e-menu?"}</h2>
      <p>
        {ar
          ? "شاركنا رأيك في تجربة التصفح والطلب؛ يسعدنا سماع ما أعجبك أو أي اقتراح لتحسين المنيو. الاسم ورقم الهاتف اختياريان تمامًا."
          : "Share your thoughts on browsing and ordering — we’d love to hear what you enjoyed or how we can make it even better. Name and phone are completely optional."}
      </p>
    </div>
    {submitted ? <div className="feedback-success" role="status"><CircleCheck aria-hidden="true" />{ar ? "شكرًا لرأيك!" : "Thank you for your feedback!"}</div> :
      <form className="feedback-form" onSubmit={onSubmit} noValidate>
        <fieldset>
          <legend>{ar ? "اختر رأيك" : "Choose your answer"}</legend>
          <div className="feedback-choices">{options.map(({ value, Icon, ar: arLabel, en: enLabel }) =>
            <label className="feedback-choice" key={value}>
              <input type="radio" name="feedback-rating" value={value} checked={rating === value} onChange={() => setRating(value)} required />
              <Icon aria-hidden="true" /><span>{ar ? arLabel : enLabel}</span>
            </label>,
          )}</div>
        </fieldset>
        <label className="feedback-comment">{ar ? "تعليق إضافي (اختياري)" : "Additional comment (optional)"}
          <textarea maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} placeholder={ar ? "شاركنا ما أعجبك، اقتراحك، أو أي ملاحظة لتحسين تجربتك…" : "Share what you loved, a suggestion, or anything we can improve…"} />
        </label>
        <label className="feedback-public-consent">
          <input type="checkbox" checked={allowPublicReview} onChange={(event) => setAllowPublicReview(event.target.checked)} />
          <span>{ar ? "أوافق على عرض تعليقي وتقييمي علنًا على المنيو بعد مراجعته. لن يُعرض اسمي أو رقم هاتفي." : "I agree to display my comment and rating publicly on the menu after review. My name and phone number will not be shown."}</span>
        </label>
        <div className="feedback-contact-block">
          <small className="feedback-contact-hint">
            {ar
              ? "تحب تشارك اسمك أو نتابع معك بخصوص رأيك؟ (اختياري)"
              : "Want to include your name or have us follow up with you? (optional)"}
          </small>
          <div className="feedback-contact-grid">
            <label className="feedback-field">
              <span>{ar ? "الاسم (اختياري)" : "Name (optional)"}</span>
              <input
                type="text"
                maxLength={100}
                value={contactName}
                onChange={(event) => setContactName(event.target.value)}
                placeholder={ar ? "اسمك" : "Your name"}
              />
            </label>
            <label className="feedback-field">
              <span>{ar ? "رقم الهاتف (اختياري)" : "Phone number (optional)"}</span>
              <input
                type="tel"
                inputMode="tel"
                dir="ltr"
                maxLength={30}
                value={contactPhone}
                onChange={(event) => { setError(""); setContactPhone(event.target.value); }}
                placeholder={ar ? "مثال: 01012345678" : "e.g. 01012345678"}
              />
            </label>
          </div>
        </div>
        {error && <p className="feedback-error" role="alert">{error}</p>}
        <button className="feedback-submit" type="submit" disabled={!rating || pending}>
          {pending ? <LoaderCircle className="btn-spinner" aria-hidden="true" /> : <Send aria-hidden="true" />}
          <span>{pending ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "أرسل رأيك" : "Send feedback")}</span>
        </button>
      </form>}
  </section>
  </>;
}
