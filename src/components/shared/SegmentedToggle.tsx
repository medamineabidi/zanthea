import type { ReactNode, ComponentType } from "react";

export type SegmentedToggleRadius = "default" | "rounded";

export interface SegmentedToggleOption<T extends string> {
    value: T;
    label: string;
    icon?: ComponentType<{ className?: string }>;
}

export interface SegmentedToggleProps<T extends string> {
    options: SegmentedToggleOption<T>[];
    value: T;
    onChange: (v: T) => void;
    suffix?: (option: T) => ReactNode;
    radius?: SegmentedToggleRadius;
}

const RADIUS_CLASS: Record<SegmentedToggleRadius, string> = {
    default: "rounded-md",
    rounded: "rounded-lg",
};

export function SegmentedToggle<T extends string>({
    options,
    value,
    onChange,
    suffix,
    radius = "default",
}: SegmentedToggleProps<T>) {
    const radiusClass = RADIUS_CLASS[radius];

    return (
        <div className="flex items-center gap-1.5">
            {options.map((opt) => {
                const active = value === opt.value;

                return (
                    <button
                        key={opt.value}
                        type="button"
                        onClick={() => onChange(opt.value)}
                        className={`inline-flex h-8 items-center gap-1.5 ${radiusClass} border px-3 font-ui text-xs transition-all duration-200 ${
                            active
                                ? "border-zinc-700 bg-zinc-900/80 text-zinc-100"
                                : "border-transparent text-zinc-500 hover:bg-zinc-900/40 hover:text-zinc-300"
                        }`}
                    >
                        {opt.icon && (
                            <opt.icon
                                className={`h-3.5 w-3.5 shrink-0 ${
                                    active ? "text-zinc-400" : "text-zinc-600"
                                }`}
                            />
                        )}
                        <span>{opt.label}</span>

                        {suffix && (
                            <span
                                className={`font-data text-[10px] tabular-nums ${
                                    active ? "text-zinc-400" : "text-zinc-600"
                                }`}
                            >
                                {suffix(opt.value)}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
