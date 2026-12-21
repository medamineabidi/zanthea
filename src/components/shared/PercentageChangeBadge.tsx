const POSITIVE = "#5cc794";
const NEGATIVE = "#dd6b62";
const NEUTRAL = "#71717a";

const POSITIVE_BG = "rgba(92, 199, 148, 0.12)";
const NEGATIVE_BG = "rgba(221, 107, 98, 0.12)";
const ZERO_BG = "rgba(255, 255, 255, 0.06)";

interface PercentageChangeBadgeProps {
    value: number;
    className?: string;
}

export function PercentageChangeBadge({ value, className }: PercentageChangeBadgeProps) {
    const isPositive = value > 0;
    const isZero = value === 0;

    const textColor = isPositive ? POSITIVE : isZero ? NEUTRAL : NEGATIVE;
    const bgColor = isPositive ? POSITIVE_BG : isZero ? ZERO_BG : NEGATIVE_BG;

    return (
        <span
            className={`inline-flex items-center font-data rounded-md px-2 py-0.5 text-[12px] font-bold [font-variant-numeric:tabular-nums] ${className}`}
            style={{ color: textColor, backgroundColor: bgColor }}
        >
            {isPositive ? "+" : ""}{value.toFixed(2)}%
        </span>
    );
}
