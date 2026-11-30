import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LuCheck as Check, LuX as X } from "react-icons/lu";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";

type Localized = { ar: string; en: string };
type OrderItem = {
  name?: Localized; productName?: Localized; quantity: number; salesUnit?: "piece" | "kg"; unit?: "piece" | "kg";
  note?: string; lineTotal: number; choices?: Array<{ groupName: Localized; choiceName: Localized; priceDelta: number }>;
};
type Order = { _id: string; reference: string; createdAt: string; status: "whatsapp_opened" | "confirmed" | "cancelled"; total: number; items: OrderItem[] };

const statusLabel: Record<Order["status"], string> = { whatsapp_opened: "فُتح واتساب", confirmed: "تم تأكيده", cancelled: "ملغي" };

export function OrdersPage() {
  const queryClient = useQueryClient();
  const query = useQuery<Order[]>({ queryKey: ["orders"], queryFn: () => apiRequest("/dashboard/orders"), refetchInterval: 30_000 });
  const status = useMutation({
    mutationFn: ({ id, value }: { id: string; value: "confirmed" | "cancelled" }) => apiRequest(`/dashboard/orders/${id}/status`, { method: "PATCH", body: JSON.stringify({ status: value }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["orders"] }),
  });

  return <><PageTitle eyebrow="إدارة الطلبات" title="طلبات واتساب" />
    <p className="orders-explain">يُسجَّل الطلب عند ضغط العميل زر واتساب. حالة «فُتح واتساب» لا تعني أن الرسالة وصلت؛ أكّد الطلب بعد مراجعة المحادثة.</p>
    {query.isLoading && <Skeleton />}
    {query.isError && <div className="page-error">تعذر تحميل الطلبات. <button onClick={() => query.refetch()}>إعادة المحاولة</button></div>}
    {status.isError && <div role="alert" className="page-error">{status.error instanceof Error ? status.error.message : "تعذر تغيير حالة الطلب."}</div>}
    {query.data?.length === 0 && <div className="table-empty">لا توجد طلبات بعد.</div>}
    <div className="order-list">{query.data?.map((order) => <article key={order._id} className="order-card">
      <header><div><strong>طلب #{order.reference}</strong><small>{new Date(order.createdAt).toLocaleString("ar-EG")}</small></div><span>{statusLabel[order.status] || order.status}</span></header>
      <ul>{order.items.map((item, index) => <li key={index}>
        <b>{item.name?.ar || item.productName?.ar || "صنف"}</b> · {item.quantity} {item.salesUnit === "kg" || item.unit === "kg" ? "كجم" : "قطعة"}
        {Boolean(item.choices?.length) && <p>الاختيارات: {item.choices!.map((choice) => `${choice.groupName?.ar || ""}: ${choice.choiceName?.ar || ""}`).join("، ")}</p>}
        {item.note && <p>ملاحظة: {item.note}</p>}
        <small>{item.lineTotal.toLocaleString("ar-EG")} ج.م</small>
      </li>)}</ul>
      <footer><strong>الإجمالي: {order.total.toLocaleString("ar-EG")} ج.م</strong>
        {order.status === "whatsapp_opened" && <div><button className="primary" disabled={status.isPending} onClick={() => status.mutate({ id: order._id, value: "confirmed" })}><Check aria-hidden="true" /> تأكيد الاستلام</button><button className="secondary" disabled={status.isPending} onClick={() => status.mutate({ id: order._id, value: "cancelled" })}><X aria-hidden="true" /> إلغاء</button></div>}
      </footer>
    </article>)}</div>
  </>;
}
