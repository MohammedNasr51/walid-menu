import { useState, type FormEvent } from "react";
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
  const [pending, setPending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const ar = language === "ar";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rating || pending) return;
    setPending(true);
    setError("");
    try {
      await submitFeedback(rating, language, comment);
      setSubmitted(true);
    } catch {
      setError(ar ? "تعذر إرسال رأيك. حاول مرة أخرى." : "Could not send your feedback. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return <section className="feedback-section" aria-labelledby="feedback-title">
    <div className="feedback-intro">
      <span>{ar ? "رأيك يهمنا" : "Your opinion matters"}</span>
      <h2 id="feedback-title">{ar ? "هل أعجبتك تجربة المنيو الإلكتروني؟" : "Did you enjoy the experience of this e-menu?"}</h2>
      <p>{ar ? "ساعدنا على تطوير تجربة التصفح والطلب. التقييم مجهول ولا يحتاج اسمًا أو رقم هاتف." : "Help us improve your browsing and ordering experience. Your feedback is anonymous; no name or phone number is needed."}</p>
    </div>
    {submitted ? <div className="feedback-success" role="status"><CircleCheck aria-hidden="true" />{ar ? "شكرًا لرأيك!" : "Thank you for your feedback!"}</div> :
      <form className="feedback-form" onSubmit={onSubmit}>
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
          <textarea maxLength={500} value={comment} onChange={(event) => setComment(event.target.value)} placeholder={ar ? "اكتب اقتراحك هنا..." : "Write a suggestion here..."} />
        </label>
        {error && <p className="feedback-error" role="alert">{error}</p>}
        <button className="feedback-submit" type="submit" disabled={!rating || pending}><Send aria-hidden="true" />{pending ? (ar ? "جارٍ الإرسال..." : "Sending...") : (ar ? "أرسل رأيك" : "Send feedback")}</button>
      </form>}
  </section>;
}
