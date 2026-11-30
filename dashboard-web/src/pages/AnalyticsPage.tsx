import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  LuCircleCheck as CheckCircle2,
  LuEye as Eye,
  LuMousePointerClick as MousePointerClick,
  LuShoppingBag as ShoppingBag,
  LuShoppingCart as ShoppingCart,
  LuSparkles as Sparkles,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { AnalyticsData } from "../types";

function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function daysAgoRange(days: number): { from: string; to: string } {
  const now = new Date();
  const to = formatUtcDate(now);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
  return { from: formatUtcDate(start), to };
}

export function AnalyticsPage() {
  const initial = daysAgoRange(30);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);

  const query = useQuery<AnalyticsData>({
    queryKey: ["analytics", from, to],
    queryFn: () => {
      const params = new URLSearchParams({ from, to });
      return apiRequest(`/dashboard/analytics?${params.toString()}`);
    },
  });

  const applyPreset = (days: number) => {
    const next = daysAgoRange(days);
    setFrom(next.from);
    setTo(next.to);
  };

  return <>
    <PageTitle eyebrow="الأداء والتفاعل" title="تحليلات المنيو والطلبات" />
    <p className="orders-explain">
      النقرات على زر واتساب وبدايات الطلب تمثّل محاولات طلب فقط وليست مبيعات مؤكدة؛ المبيعات المؤكدة هي الطلبات التي أكدها فريق العمل يدويًا.
    </p>

    <div className="toolbar insights-toolbar">
      <div className="date-range-inputs">
        <label>من
          <input type="date" dir="ltr" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>إلى
          <input type="date" dir="ltr" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>
      <div className="preset-buttons">
        <button type="button" className="secondary small-button" onClick={() => applyPreset(7)}>آخر 7 أيام</button>
        <button type="button" className="secondary small-button" onClick={() => applyPreset(30)}>آخر 30 يومًا</button>
        <button type="button" className="secondary small-button" onClick={() => applyPreset(90)}>آخر 90 يومًا</button>
      </div>
    </div>

    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        {query.error instanceof Error ? query.error.message : "تعذر تحميل التحليلات."}
        <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <>
        <div className="insights-stats">
          <div className="stat">
            <div><Eye /></div>
            <span>زيارات المنيو</span>
            <strong>{query.data.summary.menuViews.toLocaleString("ar-EG")}</strong>
            <small>مرات فتح صفحة المنيو</small>
          </div>
          <div className="stat">
            <div><Sparkles /></div>
            <span>الاهتمام بالمنتجات</span>
            <strong>{query.data.summary.productViews.toLocaleString("ar-EG")}</strong>
            <small>مرات عرض تفاصيل المنتجات</small>
          </div>
          <div className="stat">
            <div><ShoppingCart /></div>
            <span>إضافات السلة</span>
            <strong>{query.data.summary.addToCart.toLocaleString("ar-EG")}</strong>
            <small>مرات الإضافة إلى سلة العميل</small>
          </div>
          <div className="stat">
            <div><MousePointerClick /></div>
            <span>نقرات زر الطلب</span>
            <strong>{query.data.summary.checkoutClicks.toLocaleString("ar-EG")}</strong>
            <small>ضغطات زر واتساب (ليست مبيعات مؤكدة)</small>
          </div>
          <div className="stat">
            <div><ShoppingBag /></div>
            <span>بدايات الطلب المحفوظة</span>
            <strong>{query.data.summary.orderStarts.toLocaleString("ar-EG")}</strong>
            <small>طلبات مسجلة في لوحة التحكم</small>
          </div>
          <div className="stat">
            <div><CheckCircle2 /></div>
            <span>الطلبات المؤكدة من الموظف</span>
            <strong>{query.data.summary.confirmedOrders.toLocaleString("ar-EG")}</strong>
            <small>تم تأكيدها من فريق العمل</small>
          </div>
        </div>

        <div className="insights-grid">
          <section className="order-card">
            <h3>الأصناف الأكثر طلبًا (من الطلبات المحفوظة)</h3>
            <p className="orders-explain">
              يُحسب هذا الترتيب من الطلبات المسجلة فعليًا في النظام وليس من مجرد النقرات.
            </p>
            {query.data.mostRequestedProducts.length === 0 ? (
              <div className="table-empty">لا توجد طلبات محفوظة خلال هذه الفترة.</div>
            ) : (
              <ul className="ranking-list">
                {query.data.mostRequestedProducts.map((item) => (
                  <li key={item.productId}>
                    <div>
                      <b>{item.name.ar || item.name.en || "صنف"}</b>
                      <small>
                        الكمية الإجمالية: {item.totalQuantity} {item.salesUnit === "kg" ? "كجم" : "قطعة"}
                      </small>
                    </div>
                    <div className="staff-badges">
                      <span className="badge-role">{item.orderCount} طلب</span>
                      <span className="badge-active">{item.confirmedOrderCount} مؤكد</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="order-card">
            <h3>المنتجات الأكثر تصفحًا وإضافة للسلة</h3>
            <p className="orders-explain">
              مؤشر اهتمام العملاء قبل إرسال الطلب (لا يُعد مبيعات مؤكدة).
            </p>
            {query.data.productInterest.length === 0 ? (
              <div className="table-empty">لا توجد بيانات تفاعل للمنتجات خلال هذه الفترة.</div>
            ) : (
              <ul className="ranking-list">
                {query.data.productInterest.map((item) => (
                  <li key={item.productId}>
                    <div>
                      <b>{item.name.ar || item.name.en || "منتج"}</b>
                    </div>
                    <div className="staff-badges">
                      <span className="badge-role">{item.productViews} عرض</span>
                      <span className="badge-warn">{item.addToCart} إضافة للسلة</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </>
    )}
  </>;
}
