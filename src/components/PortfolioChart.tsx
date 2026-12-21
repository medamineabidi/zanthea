import { useId, useMemo, useState } from "react";
import {
    Area,
    Bar,
    Cell,
    ComposedChart,
    ReferenceDot,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { LoadingState } from "@/components/shared/LoadingState";
import { chartTimeRanges, type ChartTimeRange } from "@/types";
import { formatAccountingMoney, formatPercent } from "@/lib/format";

const SAGE = "#8ca597";
const SAGE_TAB_BG = "rgba(140, 165, 151, 0.12)";
const POSITIVE = "#5cc794";
const NEGATIVE = "#dd6b62";

export interface ChartPoint {
    timestamp: number;
    value: number;
    total_pnl: number;
    date: string;
    dayChangePercent: number | null;
}

interface PortfolioChartProps {
    points: ChartPoint[];
    loading: boolean;
    error: string | null;
    range: ChartTimeRange;
    onRangeChange: (range: ChartTimeRange) => void;
    onOpenPerformance?: () => void;
}

function formatLongDate(date: Date): string {
    return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

function formatPointDate(isoDate: string): string {
    return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
    });
}

// Latest-value marker with a soft pulsing ring.
function LiveDot({ cx, cy }: { cx?: number; cy?: number }) {
    if (cx == null || cy == null) return null;
    return (
        <g>
            <circle
                cx={cx}
                cy={cy}
                r={7}
                fill={POSITIVE}
                fillOpacity={0.35}
                className="animate-ping [transform-box:fill-box] [transform-origin:center] motion-reduce:animate-none"
            />
            <circle cx={cx} cy={cy} r={3.5} fill={POSITIVE} stroke="#000" strokeWidth={2} />
        </g>
    );
}

export function PortfolioChart({
                                   points,
                                   loading,
                                   error,
                                   range,
                                   onRangeChange,
                                   onOpenPerformance,
                               }: PortfolioChartProps) {
    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const fillId = `pc-fill-${uid}`;
    const strokeId = `pc-stroke-${uid}`;
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);

    // Line sits in the upper ~60% of the chart, daily-change bars in a band below it.
    const valueDomain = useMemo<[number, number]>(() => {
        if (points.length === 0) return [0, 1];
        const values = points.map((p) => p.value);
        const lo = Math.min(...values);
        const hi = Math.max(...values);
        const span = hi - lo || Math.max(hi * 0.02, 1);
        return [lo - span * 0.75, hi + span * 0.1];
    }, [points]);

    const pctDomain = useMemo<[number, number]>(() => {
        const max = Math.max(0.5, ...points.map((p) => Math.abs(p.dayChangePercent ?? 0)));
        return [-max * 1.1, max * 6];
    }, [points]);

    const first = points[0] ?? null;
    const last = points.length > 0 ? points[points.length - 1] : null;
    const hovering = hoverIdx != null && points[hoverIdx] != null;
    const shown = hovering ? points[hoverIdx!] : last;

    const periodChange =
        first && last && first.value !== 0 ? ((last.value - first.value) / first.value) * 100 : null;
    const headlineChange = hovering ? shown?.dayChangePercent ?? null : periodChange;
    const changeColor =
        headlineChange == null || headlineChange === 0 ? "#a1a1aa" : headlineChange > 0 ? POSITIVE : NEGATIVE;
    const ChangeIcon =
        headlineChange == null || headlineChange === 0 ? Minus : headlineChange > 0 ? ArrowUpRight : ArrowDownRight;

    const initialLoading = loading && points.length === 0;

    return (
        <div className="min-h-0 flex-1 flex flex-col">
            <div className="group relative flex-1 min-h-0">
                <div className="absolute inset-0 cursor-pointer" onClick={onOpenPerformance}>
                    {initialLoading ? (
                        <div className="flex h-full items-center justify-center">
                            <LoadingState />
                        </div>
                    ) : error ? (
                        <div className="flex h-full items-center justify-center text-center">
                            <div>
                                <p className="text-sm text-[#dd6b62]">Unable to load portfolio history</p>
                                <p className="mt-1 text-xs text-[#565550]">{error}</p>
                            </div>
                        </div>
                    ) : points.length === 0 ? (
                        <div className="flex h-full items-center justify-center text-center">
                            <div>
                                <p className="text-sm text-[#565550]">No portfolio history for this period</p>
                                <p className="mt-1 text-xs text-[#565550] opacity-70">
                                    History will build as daily snapshots are recorded.
                                </p>
                            </div>
                        </div>
                    ) : points.length === 1 ? (
                        <div className="flex h-full items-center justify-center text-center">
                            <div>
                                <p className="text-sm text-zinc-400 [font-variant-numeric:tabular-nums]">
                                    {formatAccountingMoney(points[0].value)}
                                </p>
                                <p className="mt-1 text-xs text-[#565550]">{points[0].date}</p>
                            </div>
                        </div>
                    ) : (
                        <div
                            className={`relative h-full transition-opacity duration-300 ${
                                loading ? "opacity-50" : "opacity-100"
                            } [&_.recharts-area-curve]:[filter:drop-shadow(0_0_6px_rgba(92,199,148,0.28))]`}
                        >
                            {/* dotted backdrop */}
                            <div
                                className="pointer-events-none absolute inset-0"
                                style={{
                                    backgroundImage:
                                        "radial-gradient(circle at center, rgba(228,228,231,.10) 0 0.6px, transparent 0.8px)",
                                    backgroundSize: "10px 10px",
                                    maskImage:
                                        "radial-gradient(ellipse 48% 56% at 50% 50%, rgba(0,0,0,.55) 0%, transparent 72%)",
                                    WebkitMaskImage:
                                        "radial-gradient(ellipse 48% 56% at 50% 50%, rgba(0,0,0,.55) 0%, transparent 72%)",
                                }}
                            />

                            {/* live header: follows the hovered day, falls back to latest value */}
                            <div className="pointer-events-none absolute left-2 top-0 z-10">
                                <p className="text-[11px] tracking-[0.04em] text-zinc-500">
                                    {hovering && shown ? formatPointDate(shown.date) : `Portfolio value · ${range}`}
                                </p>
                                <div className="mt-1.5 flex items-baseline gap-3">
                                    <span className="font-data text-4xl font-semibold text-zinc-50 leading-none tracking-tight [font-variant-numeric:tabular-nums]">
                                        {(() => {
                                            if (!shown) return "—";
                                            const rawPrice = formatAccountingMoney(shown.value);
                                            const match = rawPrice.match(/^([^\d]*)([\d,]+)(\.\d+)?(.*)$/);

                                            if (!match) return rawPrice;

                                            const [, prefix, integerPart, decimalPart, suffix] = match;

                                            return (
                                                <>
                                                    {prefix}{integerPart}
                                                    {decimalPart && (
                                                        <span className="text-zinc-500">
                                                            {decimalPart}
                                                        </span>
                                                    )}
                                                    {suffix}
                                                </>
                                            );
                                        })()}
                                    </span>
                                    {headlineChange != null && Number.isFinite(headlineChange) && (
                                        <span
                                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold transition-colors duration-200 [font-variant-numeric:tabular-nums]"
                                            style={{
                                                color: changeColor,
                                                backgroundColor:
                                                    headlineChange === 0
                                                        ? "rgba(161,161,170,0.12)"
                                                        : headlineChange > 0
                                                            ? "rgba(92,199,148,0.12)"
                                                            : "rgba(221,107,98,0.12)",
                                            }}
                                        >
                                            <ChangeIcon className="h-3 w-3" />
                                            {formatPercent(headlineChange, { sign: "always" })}
                                            <span className="font-normal opacity-60">{hovering ? "that day" : range}</span>
                                        </span>
                                    )}
                                </div>
                            </div>

                            {onOpenPerformance && (
                                <span className="pointer-events-none absolute right-2 top-1 z-10 inline-flex -translate-y-0.5 items-center gap-1 text-[11px] text-zinc-500 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100">
                                    Open performance
                                    <ArrowUpRight className="h-3 w-3" />
                                </span>
                            )}

                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart
                                    data={points}
                                    margin={{ top: 76, right: 12, left: 8, bottom: 8 }}
                                    onMouseMove={(state: any) => {
                                        const i = Number(state?.activeTooltipIndex);
                                        setHoverIdx(Number.isInteger(i) ? i : null);
                                    }}
                                    onMouseLeave={() => setHoverIdx(null)}
                                >
                                    <defs>
                                        <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="0%" stopColor={POSITIVE} stopOpacity={0.26} />
                                            <stop offset="70%" stopColor={POSITIVE} stopOpacity={0.05} />
                                            <stop offset="100%" stopColor={POSITIVE} stopOpacity={0} />
                                        </linearGradient>
                                        <linearGradient id={strokeId} x1="0" y1="0" x2="1" y2="0">
                                            <stop offset="0%" stopColor="#a1a1aa" />
                                            <stop offset="100%" stopColor="#f4f4f5" />
                                        </linearGradient>
                                    </defs>

                                    <XAxis
                                        dataKey="timestamp"
                                        type="number"
                                        scale="time"
                                        domain={["dataMin", "dataMax"]}
                                        hide
                                    />
                                    <YAxis yAxisId="pct" domain={pctDomain} hide />
                                    <YAxis yAxisId="value" domain={valueDomain} hide />

                                    <Tooltip content={() => null} cursor={false} />

                                    {hovering && (
                                        <ReferenceLine
                                            yAxisId="value"
                                            x={points[hoverIdx!].timestamp}
                                            stroke="rgba(255,255,255,0.22)"
                                            strokeDasharray="3 4"
                                        />
                                    )}

                                    <Bar
                                        yAxisId="pct"
                                        dataKey="dayChangePercent"
                                        radius={[2, 2, 2, 2]}
                                        maxBarSize={5}
                                        isAnimationActive
                                        animationBegin={300}
                                        animationDuration={700}
                                        animationEasing="ease-out"
                                    >
                                        {points.map((point, idx) => (
                                            <Cell
                                                key={`bar-${point.date}`}
                                                fill={
                                                    point.dayChangePercent == null
                                                        ? "transparent"
                                                        : point.dayChangePercent >= 0
                                                            ? POSITIVE
                                                            : NEGATIVE
                                                }
                                                fillOpacity={hoverIdx === idx ? 0.95 : 0.5}
                                                style={{ transition: "fill-opacity 150ms ease" }}
                                            />
                                        ))}
                                    </Bar>

                                    <Area
                                        yAxisId="value"
                                        type="monotone"
                                        dataKey="value"
                                        baseValue="dataMin"
                                        stroke={`url(#${strokeId})`}
                                        strokeWidth={2}
                                        strokeLinecap="round"
                                        fill={`url(#${fillId})`}
                                        dot={false}
                                        activeDot={{ r: 5, strokeWidth: 2, stroke: "#09090b", fill: "#f4f4f5" }}
                                        isAnimationActive
                                        animationDuration={1100}
                                        animationEasing="ease-out"
                                    />

                                    {last && (
                                        <ReferenceDot
                                            yAxisId="value"
                                            x={last.timestamp}
                                            y={last.value}
                                            shape={(p: any) => <LiveDot cx={p.cx} cy={p.cy} />}
                                        />
                                    )}
                                </ComposedChart>
                            </ResponsiveContainer>
                        </div>
                    )}
                </div>
            </div>

            {/* Footer: time range selection (unchanged) */}
            <div className="mt-4 shrink-0">
                <div className="flex items-center justify-between border-t border-white/[0.05] pt-4">
                    <div className="flex items-center gap-2">
                        <span
                            className="h-[3px] w-[3px] shrink-0 rounded-full"
                            style={{ backgroundColor: "#D4AF37", opacity: 0.65 }}
                        />
                        <span className="text-[9px] font-medium uppercase tracking-[0.14em] text-[#565550] [font-variant-numeric:tabular-nums]">
                            {formatLongDate(new Date()).toUpperCase()}
                        </span>
                    </div>
                    <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.04] p-0.5">
                        {chartTimeRanges.map((r) => {
                            const isActive = range === r;
                            return (
                                <button
                                    key={r}
                                    onClick={() => onRangeChange(r)}
                                    className="rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-all duration-150"
                                    style={{
                                        color: isActive ? SAGE : "#565550",
                                        backgroundColor: isActive ? SAGE_TAB_BG : "transparent",
                                    }}
                                >
                                    {r}
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}