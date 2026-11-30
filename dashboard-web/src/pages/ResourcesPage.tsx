import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LuCakeSlice as CakeSlice,
  LuCopy as Copy,
  LuPencil as Edit3,
  LuLayers as Layers3,
  LuMapPin as MapPin,
  LuPlus as Plus,
  LuSearch as Search,
  LuTrash2 as Trash2,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CreateResourceModal } from "../components/CreateResourceModal";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { ResourceItem, ResourceType } from "../types";

const labels = {
  categories: { title: "الأقسام", singular: "قسم" },
  products: { title: "المنتجات", singular: "منتج" },
  locations: { title: "الفروع والتواصل", singular: "فرع" },
};

export function ResourcesPage({ type }: { type: ResourceType }) {
  const queryClient = useQueryClient();
  const [formItem, setFormItem] = useState<ResourceItem | "new" | null>(null);
  const [deleteItem, setDeleteItem] = useState<ResourceItem | null>(null);
  const [search, setSearch] = useState("");
  const query = useQuery<ResourceItem[]>({ queryKey: [type], queryFn: () => apiRequest(`/dashboard/${type}`) });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [type] });
    queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/dashboard/${type}/${id}`, { method: "DELETE" }),
    onSuccess: () => { refresh(); setDeleteItem(null); },
  });
  const duplicate = useMutation({
    mutationFn: (id: string) => apiRequest(`/dashboard/products/${id}/duplicate`, { method: "POST" }),
    onSuccess: refresh,
  });

  const items = (query.data || []).filter((item) =>
    `${item.name?.ar || item.label?.ar || ""} ${item.name?.en || item.label?.en || ""}`
      .toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );

  const itemName = deleteItem?.name?.ar || deleteItem?.label?.ar || labels[type].singular;

  return <>
    <PageTitle eyebrow="إدارة المحتوى" title={labels[type].title} action={<button className="primary" onClick={() => setFormItem("new")}><Plus /> إضافة {labels[type].singular}</button>} />
    <div className="toolbar"><div><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ابحث هنا…" /></div><span>{items.length} عناصر</span></div>
    {query.isError && <div className="page-error"><b>تعذر تحميل البيانات</b><button className="secondary" onClick={() => query.refetch()}>إعادة المحاولة</button></div>}
    <div className="table"><div className="tr head"><span>الاسم</span><span>{type === "products" ? "السعر" : "التفاصيل"}</span><span>الحالة</span><span>إجراءات</span></div>
      {query.isLoading ? <Skeleton /> : items.map((item) => {
        const active = type === "products" ? item.available : item.visible;
        return <div className="tr" key={item._id}>
          <span className="item"><i>{type === "products" ? <CakeSlice aria-hidden="true" /> : type === "locations" ? <MapPin aria-hidden="true" /> : <Layers3 aria-hidden="true" />}</i><b>{item.name?.ar || item.label?.ar}</b><small>{item.name?.en || item.label?.en}</small></span>
          <span>{type === "products" ? `${item.basePrice ?? 0} ج.م` : item.phone || item.description?.ar || item.address?.ar || "—"}</span>
          <span><em className={active ? "ok" : "muted"}>{active ? "نشط" : "مخفي"}</em></span>
          <span className="actions">
            <button onClick={() => setFormItem(item)} aria-label={`تعديل ${item.name?.ar || item.label?.ar || labels[type].singular}`}><Edit3 /></button>
            {type === "products" && <button onClick={() => duplicate.mutate(item._id)} disabled={duplicate.isPending} aria-label="نسخ المنتج"><Copy /></button>}
            <button className="delete-action" onClick={() => setDeleteItem(item)} aria-label="حذف"><Trash2 /></button>
          </span>
        </div>;
      })}
      {!query.isLoading && !query.isError && items.length === 0 && <div className="table-empty">لا توجد عناصر مطابقة</div>}
    </div>

    {formItem && <CreateResourceModal type={type} item={formItem === "new" ? undefined : formItem} onClose={() => setFormItem(null)} />}
    {deleteItem && <ConfirmDialog
      title={`حذف ${labels[type].singular}`}
      message={`هل أنت متأكد من حذف «${itemName}»؟ لن يظهر هذا العنصر في القائمة بعد الحذف.`}
      pending={remove.isPending}
      error={remove.isError ? (remove.error instanceof Error ? remove.error.message : "تعذر حذف العنصر") : undefined}
      onConfirm={() => remove.mutate(deleteItem._id)}
      onCancel={() => { remove.reset(); setDeleteItem(null); }}
    />}
  </>;
}
