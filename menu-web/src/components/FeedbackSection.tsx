import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { LuCircleCheck as CircleCheck, LuMinus as Minus, LuSend as Send, LuThumbsDown as ThumbsDown, LuThumbsUp as ThumbsUp } from "react-icons/lu";
import { submitFeedback, type FeedbackRating } from "../insights";
import type { Language } from "../types";

const options = [
  { value: "better", Icon: ThumbsUp, ar: "أعجبتني", en: "Liked it" },
  { value: "same", Icon: Minus, ar: "جيدة", en: "Okay" },
  { value: "worse", Icon: ThumbsDown, ar: "تحتاج تحسين", en: "Needs work" },
] as const;

export function FeedbackSection({ language }: { language: Language }) {
  const [rating, setRating] = useState<FeedbackRating | "">("");
  const [comment, setComment] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const ar = language === "ar";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating || pending) return;
    setError("");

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
      });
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

  return <section className="feedback-section" aria-labelledby="feedback-title">
    <div className="feedback-intro">
      <span>{ar ? "رأيك يهمنا" : "Your opinion matters"}</span>
      <h2 id="feedback-title">{ar ? "هل أعجبتك تجربة المنيو الإلكتروني؟" : "Did you enjoy the experience of this e-menu?"}</h2>
      <p>
        {ar
          ? "ساعدنا على تطوير تجربة التصفح والطلب. الاسم ورقم الهاتف اختياريان تمامًا، اتركهما فقط إذا واجهت مشكلة وتريد منا التواصل معك."
          : "Help us improve your browsing and ordering experience. Name and phone number are completely optional—only include them if you had an issue and would like us to call you."}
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
          <textarea maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} placeholder={ar ? "اكتب اقتراحك أو أي مشكلة واجهتك هنا..." : "Write a suggestion or any issue you faced here..."} />
        </label>
        <div className="feedback-contact-block">
          <small className="feedback-contact-hint">
            {ar
              ? "واجهت مشكلة وتريد منا التواصل معك؟ (اختياري)"
              : "Had an issue and want us to follow up? (optional)"}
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
        <button className="feedback-submit" type="submit" disabled={!rating || pending}><Send aria-hidden="true" />{pending ? (ar ? "جارٍ الإرسال..." : "Sending...") : (ar ? "أرسل رأيك" : "Send feedback")}</button>
      </form>}
  </section>;
}
