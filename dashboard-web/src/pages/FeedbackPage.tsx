import { useQuery } from "@tanstack/react-query";
import { LuThumbsDown as ThumbsDown, LuThumbsUp as ThumbsUp, LuMinus as Minus } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { FeedbackData } from "../types";

const RATING_LABELS: Record<"better" | "same" | "worse", string> = {
  better: "أعجبتهم التجربة",
  same: "تجربة جيدة",
  worse: "تحتاج تحسين",
};

const RATING_CLASS: Record<"better" | "same" | "worse", string> = {
  better: "badge-active",
  same: "badge-warn",
  worse: "badge-disabled",
};

export function FeedbackPage() {
  const query = useQuery<FeedbackData>({
    queryKey: ["feedback"],
    queryFn: () => apiRequest("/dashboard/feedback"),
  });

  return <>
    <PageTitle eyebrow="تقييم التجربة" title="آراء العملاء في المنيو الإلكتروني" />
    <p className="orders-explain">
      ملخص تقييمات العملاء لتجربة المنيو الإلكتروني. تُجمع الآراء بشكل مجهول بالكامل دون حفظ أي بيانات شخصية للعميل.
    </p>

    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل آراء العملاء. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <>
        <div className="feedback-stats">
          <div className="stat">
            <div><ThumbsUp /></div>
            <span>أعجبتهم التجربة</span>
            <strong>{query.data.percentages.better}%</strong>
            <small>{query.data.counts.better.toLocaleString("ar-EG")} من {query.data.total.toLocaleString("ar-EG")} تقييم</small>
            <div className="percent-bar"><i style={{ width: `${query.data.percentages.better}%` }} className="bar-better" /></div>
          </div>
          <div className="stat">
            <div><Minus /></div>
            <span>تجربة جيدة</span>
            <strong>{query.data.percentages.same}%</strong>
            <small>{query.data.counts.same.toLocaleString("ar-EG")} من {query.data.total.toLocaleString("ar-EG")} تقييم</small>
            <div className="percent-bar"><i style={{ width: `${query.data.percentages.same}%` }} className="bar-same" /></div>
          </div>
          <div className="stat">
            <div><ThumbsDown /></div>
            <span>تحتاج تحسين</span>
            <strong>{query.data.percentages.worse}%</strong>
            <small>{query.data.counts.worse.toLocaleString("ar-EG")} من {query.data.total.toLocaleString("ar-EG")} تقييم</small>
            <div className="percent-bar"><i style={{ width: `${query.data.percentages.worse}%` }} className="bar-worse" /></div>
          </div>
        </div>

        <section className="order-card">
          <h3>أحدث التعليقات ({query.data.recentComments.length})</h3>
          {query.data.recentComments.length === 0 ? (
            <div className="table-empty">لا توجد تعليقات مكتوبة بعد.</div>
          ) : (
            <div className="feedback-comments">
              {query.data.recentComments.map((item) => (
                <article key={item._id} className="feedback-comment-item">
                  <header>
                    <span className={RATING_CLASS[item.rating]}>{RATING_LABELS[item.rating]}</span>
                    <small>
                      {item.createdAt ? new Date(item.createdAt).toLocaleString("ar-EG") : ""}
                    </small>
                  </header>
                  <p>{item.comment}</p>
                </article>
              ))}
            </div>
          )}
        </section>
      </>
    )}
  </>;
}
