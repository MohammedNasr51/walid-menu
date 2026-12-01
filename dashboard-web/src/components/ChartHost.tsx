import { useEffect, useState, type ReactElement } from "react";
import { ResponsiveContainer } from "recharts";

export function ChartHost({
  height = 240,
  children,
}: {
  height?: number;
  children: ReactElement;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="chart-placeholder" style={{ height }} aria-hidden="true" />;
  }

  return (
    <div className="chart-host" style={{ width: "100%", height }} dir="ltr">
      <ResponsiveContainer width="100%" height="100%">
        {children}
      </ResponsiveContainer>
    </div>
  );
}
