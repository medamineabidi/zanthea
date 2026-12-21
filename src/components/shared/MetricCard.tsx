import { ChangeValue } from "./ChangeValue";
import type { Metric } from "@/types";

function parseDelta(delta: string): { value: number; format: "currency" | "percent" | "number" } {
    const trimmed = delta.trim();
    const isPercent = trimmed.endsWith("%");
    const numericPart = trimmed.replace(/[^0-9.\-]/g, "");
    const value = parseFloat(numericPart);
    if (isNaN(value)) return { value: 0, format: "number" };
    return { value, format: isPercent ? "percent" : "number" };
}

interface MetricCardProps {
  metric: Metric;
}

export function MetricCard({ metric }: MetricCardProps) {
  const { value: deltaValue, format: deltaFormat } = parseDelta(metric.delta);

  return (
      <section className="zanthea-data-surface min-h-[168px] rounded-xl border border-zinc-800 p-5">
        <div className="mb-5 flex items-start justify-between gap-3">
          <p className="text-sm font-medium text-zinc-500">{metric.label}</p>
          <span className="inline-flex h-7 items-center rounded-md border border-zinc-800 bg-zinc-900 px-2">
          <ChangeValue value={deltaValue} format={deltaFormat} sign="always" className="text-xs" showIcon />
        </span>
        </div>
        <div className="font-data text-4xl font-semibold tracking-normal text-zinc-50">{metric.value}</div>
        <div className="mt-7 text-sm font-semibold text-zinc-100">{metric.note}</div>
        <p className="mt-2 text-sm text-zinc-500">Updated from live market positions</p>
      </section>
  );
}
