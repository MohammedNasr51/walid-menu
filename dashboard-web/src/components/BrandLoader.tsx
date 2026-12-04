type Props = {
  label?: string;
};

export function BrandLoader({ label = "جاري تجهيز لوحة التحكم" }: Props) {
  return (
    <div className="brand-loader" dir="rtl" role="status" aria-live="polite" aria-label={label}>
      <div className="brand-loader-card">
        <div className="brand-loader-emblem">
          <span className="brand-loader-ring" aria-hidden="true" />
          <div className="brand-loader-logo">
            <img src="/logo.png" alt="وليد الطنطاوي" />
          </div>
        </div>
        <strong className="brand-loader-title">وليد الطنطاوي</strong>
        <p className="brand-loader-label">{label}</p>
        <div className="brand-loader-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}
