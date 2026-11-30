import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FaFacebookF, FaInstagram, FaTiktok, FaWhatsapp } from "react-icons/fa6";
import { apiRequest } from "../api/client";
import { PageTitle, Skeleton } from "../components/PageTitle";
import type { User } from "../types";

type SocialLinks = {
  facebook: string;
  instagram: string;
  tiktok: string;
  whatsapp: string;
};

type Settings = {
  orderingWhatsapp: string;
  socialLinks?: SocialLinks;
};

const emptySocial: SocialLinks = { facebook: "", instagram: "", tiktok: "", whatsapp: "" };

export function OrderingSettingsPage({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const isOwner = user.role === "owner";

  const query = useQuery<Settings>({
    queryKey: ["ordering-settings"],
    queryFn: () => apiRequest("/dashboard/ordering-settings"),
  });

  const [number, setNumber] = useState(() => query.data?.orderingWhatsapp || "");
  const [social, setSocial] = useState<SocialLinks>(() => ({
    ...emptySocial,
    ...(query.data?.socialLinks ?? {}),
  }));

  const saveWhatsapp = useMutation({
    mutationFn: (orderingWhatsapp: string) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({ orderingWhatsapp }),
      }),
    onSuccess: (settings) => {
      setNumber(settings.orderingWhatsapp);
      queryClient.setQueryData(["ordering-settings"], settings);
    },
  });

  const saveSocial = useMutation({
    mutationFn: (socialLinks: SocialLinks) =>
      apiRequest<Settings>("/dashboard/ordering-settings", {
        method: "PATCH",
        body: JSON.stringify({ socialLinks }),
      }),
    onSuccess: (settings) => {
      setSocial({ ...emptySocial, ...(settings.socialLinks ?? {}) });
      queryClient.setQueryData(["ordering-settings"], settings);
    },
  });

  useEffect(() => {
    if (query.data) {
      setNumber(query.data.orderingWhatsapp || "");
      setSocial({ ...emptySocial, ...(query.data.socialLinks ?? {}) });
    }
  }, [query.data]);

  const submitWhatsapp = (event: FormEvent) => {
    event.preventDefault();
    saveWhatsapp.mutate(number);
  };

  const submitSocial = (event: FormEvent) => {
    event.preventDefault();
    saveSocial.mutate(social);
  };

  return <>
    <PageTitle eyebrow="إعدادات الطلب والتواصل" title="واتساب وروابط التواصل" />
    {query.isLoading && <Skeleton />}
    {query.isError && (
      <div className="page-error">
        تعذر تحميل الإعدادات. <button onClick={() => query.refetch()}>إعادة المحاولة</button>
      </div>
    )}

    {query.data && (
      <div className="settings-stack">
        <form className="ordering-settings-card" onSubmit={submitWhatsapp}>
          <h3><FaWhatsapp aria-hidden="true" /> رقم واتساب الطلبات</h3>
          <p>الطلبات الجديدة ستُحفظ في الداشبورد أولًا، ثم تُفتح رسالة واتساب لهذا الرقم.</p>
          <label>رقم واتساب بصيغة دولية، مثل 201234567890
            <input
              dir="ltr"
              type="tel"
              inputMode="tel"
              value={number}
              onChange={(event) => setNumber(event.target.value)}
              readOnly={!isOwner}
              required
            />
          </label>
          {isOwner ? (
            <button className="primary" disabled={saveWhatsapp.isPending}>
              {saveWhatsapp.isPending ? "جارٍ الحفظ..." : "حفظ رقم الطلبات"}
            </button>
          ) : (
            <small>مدير الحساب فقط يمكنه تغيير الرقم.</small>
          )}
          {saveWhatsapp.isSuccess && <div className="status-message success">تم حفظ رقم واتساب.</div>}
          {saveWhatsapp.isError && (
            <div className="status-message error">
              {saveWhatsapp.error instanceof Error ? saveWhatsapp.error.message : "تعذر حفظ الرقم."}
            </div>
          )}
        </form>

        <form className="ordering-settings-card" onSubmit={submitSocial}>
          <h3>روابط التواصل الاجتماعي (تذييل المنيو)</h3>
          <p>الروابط المضافة هنا تظهر كأيقونات في أسفل المنيو العام. اترك أي حقل فارغًا لإخفائه.</p>

          <label className="social-field-label">
            <span><FaFacebookF aria-hidden="true" /> فيسبوك (Facebook)</span>
            <input
              dir="ltr"
              type="url"
              value={social.facebook}
              onChange={(e) => setSocial((cur) => ({ ...cur, facebook: e.target.value }))}
              readOnly={!isOwner}
              placeholder="https://www.facebook.com/yourpage"
            />
          </label>

          <label className="social-field-label">
            <span><FaInstagram aria-hidden="true" /> إنستجرام (Instagram)</span>
            <input
              dir="ltr"
              type="url"
              value={social.instagram}
              onChange={(e) => setSocial((cur) => ({ ...cur, instagram: e.target.value }))}
              readOnly={!isOwner}
              placeholder="https://www.instagram.com/yourpage"
            />
          </label>

          <label className="social-field-label">
            <span><FaTiktok aria-hidden="true" /> تيك توك (TikTok)</span>
            <input
              dir="ltr"
              type="url"
              value={social.tiktok}
              onChange={(e) => setSocial((cur) => ({ ...cur, tiktok: e.target.value }))}
              readOnly={!isOwner}
              placeholder="https://www.tiktok.com/@yourpage"
            />
          </label>

          <label className="social-field-label">
            <span><FaWhatsapp aria-hidden="true" /> واتساب للتواصل في التذييل</span>
            <input
              dir="ltr"
              type="text"
              value={social.whatsapp}
              onChange={(e) => setSocial((cur) => ({ ...cur, whatsapp: e.target.value }))}
              readOnly={!isOwner}
              placeholder="https://wa.me/201234567890 أو 201234567890"
            />
          </label>

          {isOwner ? (
            <button className="primary" disabled={saveSocial.isPending}>
              {saveSocial.isPending ? "جارٍ الحفظ..." : "حفظ روابط التواصل"}
            </button>
          ) : (
            <small>مدير الحساب فقط يمكنه تعديل روابط التواصل.</small>
          )}
          {saveSocial.isSuccess && <div className="status-message success">تم حفظ روابط التواصل الاجتماعي.</div>}
          {saveSocial.isError && (
            <div className="status-message error">
              {saveSocial.error instanceof Error ? saveSocial.error.message : "تعذر حفظ الروابط."}
            </div>
          )}
        </form>
      </div>
    )}
  </>;
}
