import { LuRefreshCw as RefreshCw } from "react-icons/lu";

type Props = {
  isFetching: boolean;
  onRefresh: () => void;
  label?: string;
};

export function RefreshButton({ isFetching, onRefresh, label = "تحديث البيانات" }: Props) {
  return (
    <button
      type="button"
      className="secondary refresh-data-btn"
      disabled={isFetching}
      onClick={onRefresh}
      aria-label={label}
      title={label}
    >
      <RefreshCw className={isFetching ? "spin-icon" : ""} aria-hidden="true" />
      <span>{isFetching ? "جارٍ التحديث…" : label}</span>
    </button>
  );
}
