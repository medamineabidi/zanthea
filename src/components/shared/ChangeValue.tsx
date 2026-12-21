import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatAccountingMoney, formatMarketMoney, formatPercent, formatNumber } from "@/lib/format";
import type { CurrencyCode, MoneyUnit } from "@/api/assets";

interface ChangeValueProps {
  value: number;
  format?: "currency" | "percent" | "number";
  moneyType?: "accounting" | "market" | "transaction";
  currency?: CurrencyCode | null;
  unit?: MoneyUnit;
  decimals?: number;
  sign?: "auto" | "always" | "never";
  showIcon?: boolean;
  className?: string;
  neutralClass?: string;
}

function getChangeTone(value: number): "positive" | "negative" | "neutral" {
  if (value > 0) return "positive";
  if (value < 0) return "negative";
  return "neutral";
}

const TONE_COLORS = {
  positive: "text-emerald-500",
  negative: "text-rose-500",
  neutral: "text-zinc-400",
} as const;

export function ChangeValue({
  value,
  format = "currency",
  moneyType = "accounting",
  currency = null,
  unit = "Standard",
  decimals,
  sign = "auto",
  showIcon = false,
  className = "text-sm",
  neutralClass,
}: ChangeValueProps) {
  const tone = getChangeTone(value);
  const Icon = tone === "negative" ? ArrowDownRight : ArrowUpRight;

  let formatted: string;
  switch (format) {
    case "percent":
      formatted = formatPercent(value, { decimals, sign });
      break;
    case "number":
      formatted = formatNumber(value, { decimals });
      break;
    case "currency":
    default:
      if (moneyType === "market") {
        formatted = formatMarketMoney(value, currency, unit, { decimals, sign });
      } else if (moneyType === "transaction") {
        formatted = formatMarketMoney(value, currency, unit, { decimals, sign });
      } else {
        formatted = formatAccountingMoney(value, { decimals, sign });
      }
      break;
  }

  const colorClass = tone === "neutral" ? (neutralClass ?? TONE_COLORS.neutral) : TONE_COLORS[tone];

  return (
    <span className={`inline-flex items-center gap-1 font-semibold ${colorClass} ${className}`}>
      {showIcon && tone !== "neutral" ? <Icon className="h-3.5 w-3.5" /> : null}
      {formatted}
    </span>
  );
}
