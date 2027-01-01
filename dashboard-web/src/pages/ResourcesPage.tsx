import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  LuArrowUpDown as ArrowUpDown,
  LuCakeSlice as CakeSlice,
  LuCopy as Copy,
  LuEye as Eye,
  LuPencil as Edit3,
  LuLayers as Layers3,
  LuMapPin as MapPin,
  LuPlus as Plus,
  LuRotateCcw as RotateCcw,
  LuSearch as Search,
  LuTrash2 as Trash2,
  LuUpload as Upload,
} from "react-icons/lu";
import { apiRequest } from "../api/client";
import { friendlyError } from "../api/errors";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { CreateResourceModal } from "../components/CreateResourceModal";
import { DeliveryTimingCard } from "../components/DeliveryTimingCard";
import { EmptyState } from "../components/EmptyState";
import { ExportReportMenu } from "../components/ExportReportMenu";
import { PageTitle, Skeleton } from "../components/PageTitle";
import { RefreshButton } from "../components/RefreshButton";
import { ResourceDetailModal } from "../components/ResourceDetailModal";
import { TablePagination } from "../components/TablePagination";
import { canEditSection } from "../permissions";
import {
  DEFAULT_RESOURCE_FILTERS,
  filterAndSortResources,
  getResourceTimestamp,
  type ResourceFilterState,
  type ResourceSort,
  type ResourceStatusFilter,
  type ResourceUnitFilter,
} from "../resourceFilter";
import type { ResourceItem, ResourceType, User } from "../types";

const labels = {
  categories: { title: "الأقسام", singular: "قسم" },
  products: { title: "المنتجات", singular: "منتج" },
  locations: { title: "الفروع والمواعيد", singular: "فرع" },
};

function formatAddedDate(item: ResourceItem): string {
  const ts = getResourceTimestamp(item);
  if (!ts) return "";
  return new Date(ts).toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric" });
}

const BulkImportModal = lazy(() => import("../components/BulkImportModal"));

const RESOURCE_PAGE_SIZE = 25;

type PaginatedResourcesResponse = {
  items: ResourceItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export function ResourcesPage({ type, user }: { type: ResourceType; user?: User }) {
  const queryClient = useQueryClient();
  const canEdit = user ? canEditSection(user, type) : true;
  const [formItem, setFormItem] = useState<ResourceItem | "new" | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [viewItem, setViewItem] = useState<ResourceItem | null>(null);
  const [deleteItem, setDeleteItem] = useState<ResourceItem | null>(null);
  const [filters, setFilters] = useState<ResourceFilterState>(DEFAULT_RESOURCE_FILTERS);
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(filters.search);

  useEffect(() => {
    setFilters(DEFAULT_RESOURCE_FILTERS);
    setPage(1);
  }, [type]);

  useEffect(() => {
    setPage(1);
  }, [deferredSearch, filters.categoryId, filters.status, filters.salesUnit, filters.featuredOnly, filters.discountedOnly, filters.sortBy]);

  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("limit", String(RESOURCE_PAGE_SIZE));
    if (deferredSearch.trim()) params.set("search", deferredSearch.trim());
    if (filters.status !== "all") params.set("status", filters.status);
    if (filters.sortBy !== "order-asc") params.set("sortBy", filters.sortBy);
    if (type === "products") {
      if (filters.categoryId !== "all") params.set("categoryId", filters.categoryId);
      if (filters.salesUnit !== "all") params.set("salesUnit", filters.salesUnit);
      if (filters.featuredOnly) params.set("featuredOnly", "true");
      if (filters.discountedOnly) params.set("discountedOnly", "true");
    }
    return params.toString();
  }, [type, page, deferredSearch, filters.status, filters.sortBy, filters.categoryId, filters.salesUnit, filters.featuredOnly, filters.discountedOnly]);

  const query = useQuery<PaginatedResourcesResponse | ResourceItem[]>({
    queryKey: [type, "paginated", queryParams],
    queryFn: () => apiRequest(`/dashboard/${type}?${queryParams}`),
    placeholderData: (prev) => prev,
  });
  const categoriesQuery = useQuery<ResourceItem[]>({
    queryKey: ["categories"],
    queryFn: () => apiRequest("/dashboard/categories"),
    enabled: type === "products" || type === "categories",
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: [type] });
    queryClient.invalidateQueries({ queryKey: ["overview"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => apiRequest(`/dashboard/${type}/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      setDeleteItem(null);
      toast.success(`تم حذف ${labels[type].singular} بنجاح`);
    },
    onError: (err) => {
      toast.error(friendlyError(err, `تعذر حذف ${labels[type].singular}. يرجى المحاولة مرة أخرى.`));
    },
  });
  const duplicate = useMutation({
    mutationFn: (id: string) => apiRequest(`/dashboard/products/${id}/duplicate`, { method: "POST" }),
    onSuccess: () => {
      refresh();
      toast.success("تم نسخ المنتج بنجاح");
    },
    onError: (err) => {
      toast.error(friendlyError(err, "تعذر نسخ المنتج. يرجى المحاولة مرة أخرى."));
    },
  });

  const effectiveFilters = useMemo(
    () => (deferredSearch === filters.search ? filters : { ...filters, search: deferredSearch }),
    [filters, deferredSearch],
  );
  const isServerPaginated = Boolean(query.data && !Array.isArray(query.data));
  const fallbackFiltered = useMemo(
    () => (Array.isArray(query.data) ? filterAndSortResources(query.data, type, effectiveFilters) : []),
    [query.data, type, effectiveFilters],
  );
  const visibleItems = useMemo(() => {
    if (isServerPaginated && query.data && !Array.isArray(query.data)) {
      return query.data.items;
    }
    const start = (page - 1) * RESOURCE_PAGE_SIZE;
    return fallbackFiltered.slice(start, start + RESOURCE_PAGE_SIZE);
  }, [isServerPaginated, query.data, fallbackFiltered, page]);
  const totalCount = isServerPaginated && query.data && !Array.isArray(query.data)
    ? query.data.total
    : fallbackFiltered.length;
  const totalPages = isServerPaginated && query.data && !Array.isArray(query.data)
    ? query.data.totalPages
    : Math.max(1, Math.ceil(fallbackFiltered.length / RESOURCE_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const categoryNames = useMemo(
    () => new Map((categoriesQuery.data || []).map((cat) => [cat._id, cat.name?.ar || cat.name?.en || ""])),
    [categoriesQuery.data],
  );

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    filters.status !== "all" ||
    filters.sortBy !== "order-asc" ||
    (type === "products" && (
      filters.categoryId !== "all" ||
      filters.salesUnit !== "all" ||
      filters.featuredOnly ||
      filters.discountedOnly
    ));

  const itemName = deleteItem?.name?.ar || deleteItem?.label?.ar || labels[type].singular;

  return <>
    <PageTitle
      eyebrow="إدارة المحتوى"
      title={labels[type].title}
      action={
        <div className="resource-title-actions">
          <ExportReportMenu
            disabled={!query.data}
            getReport={() => {
              const items = isServerPaginated ? visibleItems : fallbackFiltered;
              if (type === "products") {
                const availableCount = items.filter((i) => i.available !== false).length;
                const discountedCount = items.filter((i) => i.discount && i.discount.type !== "none" && Number(i.discount.value) > 0).length;
                return {
                  fileName: "تقرير-المنتجات",
                  title: "تقرير قائمة المنتجات والأسعار",
                  kpis: [
                    { label: "إجمالي المنتجات المعروضة", value: items.length.toLocaleString("ar-EG"), tone: "teal" },
                    { label: "متوفر حاليًا", value: availableCount.toLocaleString("ar-EG"), tone: "emerald" },
                    { label: "غير متوفر", value: (items.length - availableCount).toLocaleString("ar-EG"), tone: "rose" },
                    { label: "منتجات عليها خصم", value: discountedCount.toLocaleString("ar-EG"), tone: "amber" },
                  ],
                  tables: [{
                    title: "قائمة المنتجات",
                    columns: [
                      { header: "الاسم (عربي)" },
                      { header: "الاسم (إنجليزي)" },
                      { header: "القسم" },
                      { header: "السعر الأساسي (ج.م)", align: "center" },
                      { header: "الوحدة", align: "center" },
                      { header: "الحالة", align: "center" },
                    ],
                    rows: items.map((item) => [
                      item.name?.ar || "—",
                      item.name?.en || "—",
                      categoryNames.get(item.categoryId ?? "") || "—",
                      Number(item.basePrice ?? 0),
                      item.salesUnit === "kg" ? "بالكيلو" : "بالقطعة",
                      item.available === false ? "غير متوفر" : "متوفر",
                    ]),
                  }],
                };
              }
              if (type === "categories") {
                return {
                  fileName: "تقرير-الأقسام",
                  title: "تقرير أقسام المنيو",
                  kpis: [
                    { label: "إجمالي الأقسام", value: items.length.toLocaleString("ar-EG"), tone: "indigo" },
                    { label: "أقسام ظاهرة", value: items.filter((i) => i.visible !== false).length.toLocaleString("ar-EG"), tone: "emerald" },
                  ],
                  tables: [{
                    title: "قائمة الأقسام",
                    columns: [
                      { header: "الاسم (عربي)" },
                      { header: "الاسم (إنجليزي)" },
                      { header: "الترتيب", align: "center" },
                      { header: "الظهور", align: "center" },
                    ],
                    rows: items.map((item) => [
                      item.name?.ar || "—",
                      item.name?.en || "—",
                      Number(item.sortOrder ?? 0),
                      item.visible === false ? "مخفي" : "ظاهر",
                    ]),
                  }],
                };
              }
              return {
                fileName: "تقرير-الفروع",
                title: "تقرير الفروع والمواقع",
                kpis: [
                  { label: "إجمالي الفروع", value: items.length.toLocaleString("ar-EG"), tone: "teal" },
                ],
                tables: [{
                  title: "قائمة الفروع",
                  columns: [
                    { header: "اسم الفرع" },
                    { header: "العنوان" },
                    { header: "الهاتف", align: "center" },
                    { header: "مواعيد العمل" },
                    { header: "الحالة", align: "center" },
                  ],
                  rows: items.map((item) => [
                    item.label?.ar || item.label?.en || "—",
                    item.address?.ar || item.address?.en || "—",
                    item.phone || "—",
                    item.openingHours?.ar || item.openingHours?.en || "—",
                    item.visible === false ? "مخفي" : "ظاهر",
                  ]),
                }],
              };
            }}
          />
          <RefreshButton isFetching={query.isFetching} onRefresh={() => void query.refetch()} />
          {canEdit && type === "products" ? (
            <button
              type="button"
              className="secondary"
              onClick={() => setImportOpen(true)}
              aria-label="استيراد منيو من نص أو ملف"
              title="استيراد منيو جماعي"
            >
              <Upload aria-hidden="true" /> استيراد منيو
            </button>
          ) : null}
          {canEdit ? (
            <button
              type="button"
              className="primary"
              onClick={() => setFormItem("new")}
              aria-label={`إضافة ${labels[type].singular}`}
              title={`إضافة ${labels[type].singular}`}
            >
              <Plus aria-hidden="true" /> إضافة {labels[type].singular}
            </button>
          ) : null}
        </div>
      }
    />
    <div className="toolbar resource-toolbar">
      <div className="resource-search">
        <Search aria-hidden="true" />
        <input
          value={filters.search}
          onChange={(event) => setFilters((cur) => ({ ...cur, search: event.target.value }))}
          placeholder={type === "products" ? "ابحث باسم المنتج أو وصفه…" : "ابحث هنا…"}
        />
      </div>

      <div className="resource-controls">
        {type === "products" && (
          <select
            aria-label="تصفية حسب القسم"
            value={filters.categoryId}
            onChange={(event) => setFilters((cur) => ({ ...cur, categoryId: event.target.value }))}
          >
            <option value="all">كل الأقسام</option>
            {(categoriesQuery.data || []).map((cat) => (
              <option key={cat._id} value={cat._id}>{cat.name?.ar || cat.name?.en}</option>
            ))}
          </select>
        )}

        <select
          aria-label="تصفية حسب الحالة"
          value={filters.status}
          onChange={(event) => setFilters((cur) => ({ ...cur, status: event.target.value as ResourceStatusFilter }))}
        >
          <option value="all">كل الحالات</option>
          <option value="active">{type === "products" ? "متوفر فقط" : "ظاهر فقط"}</option>
          <option value="inactive">{type === "products" ? "غير متوفر" : "مخفي فقط"}</option>
        </select>

        {type === "products" && (
          <select
            aria-label="تصفية حسب وحدة البيع"
            value={filters.salesUnit}
            onChange={(event) => setFilters((cur) => ({ ...cur, salesUnit: event.target.value as ResourceUnitFilter }))}
          >
            <option value="all">كل الوحدات</option>
            <option value="piece">بالقطعة</option>
            <option value="kg">بالكيلو</option>
          </select>
        )}

        <label className="sort-select-wrap">
          <ArrowUpDown aria-hidden="true" />
          <select
            aria-label="ترتيب العناصر"
            value={filters.sortBy}
            onChange={(event) => setFilters((cur) => ({ ...cur, sortBy: event.target.value as ResourceSort }))}
          >
            <option value="order-asc">الترتيب الافتراضي</option>
            <option value="newest">الأحدث إضافة</option>
            <option value="oldest">الأقدم إضافة</option>
            <option value="name-asc">الاسم (أ - ي)</option>
            <option value="name-desc">الاسم (ي - أ)</option>
            {type === "products" && <option value="price-asc">السعر: من الأقل للأعلى</option>}
            {type === "products" && <option value="price-desc">السعر: من الأعلى للأقل</option>}
          </select>
        </label>

        {type === "products" && (
          <div className="resource-filter-chips">
            <button
              type="button"
              className={`filter-chip ${filters.featuredOnly ? "active" : ""}`}
              aria-pressed={filters.featuredOnly}
              onClick={() => setFilters((cur) => ({ ...cur, featuredOnly: !cur.featuredOnly }))}
            >
              المميزة
            </button>
            <button
              type="button"
              className={`filter-chip ${filters.discountedOnly ? "active" : ""}`}
              aria-pressed={filters.discountedOnly}
              onClick={() => setFilters((cur) => ({ ...cur, discountedOnly: !cur.discountedOnly }))}
            >
              عليها خصم
            </button>
          </div>
        )}

        {hasActiveFilters && (
          <button
            type="button"
            className="secondary small-button reset-filters-btn"
            onClick={() => setFilters(DEFAULT_RESOURCE_FILTERS)}
          >
            <RotateCcw aria-hidden="true" /> إعادة ضبط
          </button>
        )}

        <span className="resource-count">
          {totalCount} عنصر
        </span>
      </div>
    </div>

    {query.isError && <div className="page-error"><b>تعذر تحميل البيانات</b><button className="secondary" onClick={() => query.refetch()}>إعادة المحاولة</button></div>}
    <div className="table"><div className="tr head"><span>الاسم</span><span>{type === "products" ? "السعر" : "التفاصيل"}</span><span>الحالة</span><span>إجراءات</span></div>
      {query.isLoading ? <Skeleton variant="table" /> : visibleItems.map((item) => {
        const active = type === "products" ? item.available : item.visible;
        const catLabel = type === "products" && item.categoryId ? categoryNames.get(item.categoryId) : "";
        const parentCatLabel = type === "categories" && item.parentId ? categoryNames.get(item.parentId) : "";
        const enLabel = item.name?.en || item.label?.en || "";
        const addedLabel = (filters.sortBy === "newest" || filters.sortBy === "oldest") ? formatAddedDate(item) : "";
        return <div className="tr" key={item._id}>
          <span className="item">
            <i>{type === "products" ? <CakeSlice aria-hidden="true" /> : type === "locations" ? <MapPin aria-hidden="true" /> : <Layers3 aria-hidden="true" />}</i>
            <button
              type="button"
              className="item-title-btn"
              onClick={() => setViewItem(item)}
              title="عرض التفاصيل"
            >
              {item.name?.ar || item.label?.ar}
            </button>
            <span className="item-meta">
              {enLabel && <span className="item-en" dir="ltr">{enLabel}</span>}
              {catLabel && <span className="item-cat-pill">{catLabel}</span>}
              {parentCatLabel && <span className="item-cat-pill">فرعي من: {parentCatLabel}</span>}
              {addedLabel && <span className="item-date">أُضيف {addedLabel}</span>}
            </span>
          </span>
          <span className={type === "products" ? "item-price-cell" : undefined}>
            {type === "products" ? (
              `${item.basePrice ?? 0} ج.م${item.salesUnit === "kg" ? " / كجم" : ""}`
            ) : type === "locations" ? (
              <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                <span>{item.phone || item.address?.ar || "—"}</span>
                {item.mapUrl && /^https?:\/\//i.test(item.mapUrl) && (
                  <a
                    href={item.mapUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    style={{ fontSize: 12, fontWeight: 700, color: "var(--brand)" }}
                  >
                    خرائط جوجل ↗
                  </a>
                )}
              </span>
            ) : (
              item.description?.ar || "—"
            )}
          </span>
          <span><em className={active ? "ok" : "muted"}>{active ? (type === "products" ? "متوفر" : "ظاهر") : (type === "products" ? "غير متوفر" : "مخفي")}</em></span>
          <span className="actions">
            <button
              type="button"
              className="view-action"
              onClick={() => setViewItem(item)}
              aria-label={`عرض تفاصيل ${item.name?.ar || item.label?.ar || labels[type].singular}`}
              title="عرض التفاصيل"
            >
              <Eye aria-hidden="true" />
            </button>
            {canEdit && (
              <>
                <button type="button" className="edit-action" onClick={() => setFormItem(item)} aria-label={`تعديل ${item.name?.ar || item.label?.ar || labels[type].singular}`} title="تعديل"><Edit3 aria-hidden="true" /></button>
                {type === "products" && <button type="button" className="copy-action" onClick={() => duplicate.mutate(item._id)} disabled={duplicate.isPending} aria-label={`نسخ ${item.name?.ar || labels[type].singular}`} title="نسخ"><Copy aria-hidden="true" /></button>}
                <button type="button" className="delete-action" onClick={() => setDeleteItem(item)} aria-label={`حذف ${item.name?.ar || item.label?.ar || labels[type].singular}`} title="حذف"><Trash2 aria-hidden="true" /></button>
              </>
            )}
          </span>
        </div>;
      })}
      {!query.isLoading && !query.isError && totalPages > 1 && (
        <TablePagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalCount}
          itemLabel="عنصر"
          disabled={query.isFetching}
          onPageChange={(nextPage) => setPage(nextPage)}
        />
      )}
      {!query.isLoading && !query.isError && visibleItems.length === 0 && (
        <EmptyState
          icon={
            hasActiveFilters
              ? Search
              : type === "products"
                ? CakeSlice
                : type === "categories"
                  ? Layers3
                  : MapPin
          }
          tone={
            hasActiveFilters
              ? "amber"
              : type === "products"
                ? "teal"
                : type === "categories"
                  ? "indigo"
                  : "sky"
          }
          title={
            hasActiveFilters
              ? "لا توجد عناصر مطابقة للتصفية الحالية"
              : type === "products"
                ? "لا توجد منتجات مسجلة بعد"
                : type === "categories"
                  ? "لا توجد أقسام مسجلة بعد"
                  : "لا توجد فروع مسجلة بعد"
          }
          description={
            hasActiveFilters
              ? "جرّب تعديل كلمة البحث أو مسح الفلاتر المحددة لعرض جميع العناصر."
              : `ابدأ بإضافة أول ${labels[type].singular} ليظهر مباشرة على المنيو العام.`
          }
          action={
            hasActiveFilters ? (
              <button type="button" className="secondary small-button" onClick={() => setFilters(DEFAULT_RESOURCE_FILTERS)}>
                <RotateCcw aria-hidden="true" /> عرض كل العناصر
              </button>
            ) : canEdit ? (
              <button type="button" className="primary small-button" onClick={() => setFormItem("new")}>
                <Plus aria-hidden="true" /> إضافة {labels[type].singular}
              </button>
            ) : undefined
          }
        />
      )}
    </div>

    {type === "locations" && <DeliveryTimingCard user={user} />}

    {viewItem && (
      <ResourceDetailModal
        type={type}
        item={viewItem}
        categoryLabel={type === "products" && viewItem.categoryId ? categoryNames.get(viewItem.categoryId) : undefined}
        parentCategoryLabel={type === "categories" && viewItem.parentId ? categoryNames.get(viewItem.parentId) : undefined}
        canEdit={canEdit}
        onEdit={() => {
          const target = viewItem;
          setViewItem(null);
          setFormItem(target);
        }}
        onClose={() => setViewItem(null)}
      />
    )}
    {formItem && <CreateResourceModal type={type} item={formItem === "new" ? undefined : formItem} onClose={() => setFormItem(null)} />}
    {importOpen ? (
      <Suspense fallback={null}>
        <BulkImportModal
          onClose={() => setImportOpen(false)}
          onImported={() => {
            void queryClient.invalidateQueries({ queryKey: ["products"] });
            void queryClient.invalidateQueries({ queryKey: ["categories"] });
            void queryClient.invalidateQueries({ queryKey: ["overview"] });
          }}
        />
      </Suspense>
    ) : null}
    {deleteItem && <ConfirmDialog
      title={`حذف ${labels[type].singular}`}
      message={`هل أنت متأكد من حذف «${itemName}»؟ لن يظهر هذا العنصر في القائمة بعد الحذف.`}
      pending={remove.isPending}
      error={remove.isError ? friendlyError(remove.error, "تعذر حذف العنصر") : undefined}
      onConfirm={() => remove.mutate(deleteItem._id)}
      onCancel={() => { remove.reset(); setDeleteItem(null); }}
    />}
  </>;
}
