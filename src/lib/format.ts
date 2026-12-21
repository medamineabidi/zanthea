import type { CurrencyCode, MoneyUnit } from "@/types";

type SignDisplay = "auto" | "always" | "never";

interface CurrencyOptions {
  compact?: boolean;
  decimals?: number;
  sign?: SignDisplay;
}

interface PercentOptions {
  decimals?: number;
  sign?: SignDisplay;
}

interface NumberOptions {
  decimals?: number;
  compact?: boolean;
}

interface MoneyValue {
  value: number;
  currency: CurrencyCode | null;
  unit: MoneyUnit;
}

const currencyCache = new Map<string, Intl.NumberFormat>();
const percentCache = new Map<string, Intl.NumberFormat>();
const numberCache = new Map<string, Intl.NumberFormat>();
const adaptivePriceCache = new Map<string, Intl.NumberFormat>();

const MINOR_DIGITS: Record<string, number> = {
  USD: 2,
  EUR: 2,
  GBP: 2,
  NOK: 2,
  JPY: 0,
  CHF: 2,
  CAD: 2,
  AUD: 2,
  SEK: 2,
  DKK: 2,
  CNY: 2,
  KRW: 0,
  INR: 2,
  BRL: 2,
  MXN: 2,
  NZD: 2,
  SGD: 2,
  HKD: 2,
  ZAR: 2,
  TRY: 2,
  RUB: 2,
  PLN: 2,
  CZK: 2,
  HUF: 2,
  NIS: 2,
  THB: 2,
  MYR: 2,
  IDR: 2,
  PHP: 2,
  VND: 0,
  ILS: 2,
  AED: 2,
  SAR: 2,
  QAR: 2,
  KWD: 3,
  BHD: 3,
  OMR: 3,
  JOD: 3,
  LBP: 0,
  EGP: 2,
  GBX: 0,
  Unknown: 0,
};

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW", "VND", "LBP"]);

export function minorDigitsFor(currency: CurrencyCode | null): number {
  if (currency === null || currency === "Unknown") return 2;
  return MINOR_DIGITS[currency] ?? 2;
}

export function isZeroDecimalCurrency(currency: CurrencyCode | null): boolean {
  if (currency === null) return false;
  return ZERO_DECIMAL_CURRENCIES.has(currency);
}

export function normalizeMoneyValue(mv: MoneyValue): number {
  if (mv.unit === "Minor") {
    const digits = minorDigitsFor(mv.currency);
    const divisor = Math.pow(10, digits);
    if (divisor === 0) return mv.value;
    return mv.value / divisor;
  }
  return mv.value;
}

export function getCurrencySymbol(currency: CurrencyCode | null): string {
  const map: Record<string, string> = {
    USD: "$",
    EUR: "€",
    GBP: "£",
    JPY: "¥",
    CHF: "CHF",
    CAD: "C$",
    AUD: "A$",
    SEK: "kr",
    NOK: "kr",
    DKK: "kr",
    CNY: "¥",
    KRW: "₩",
    INR: "₹",
    BRL: "R$",
    MXN: "$",
    NZD: "NZD$",
    SGD: "S$",
    HKD: "HK$",
    ZAR: "R",
    TRY: "₺",
    RUB: "₽",
    PLN: "zł",
    CZK: "Kč",
    HUF: "Ft",
    NIS: "₪",
    THB: "฿",
    MYR: "RM",
    IDR: "Rp",
    PHP: "₱",
    VND: "₫",
    ILS: "₪",
    AED: "د.إ",
    SAR: "﷼",
    QAR: "﷼",
    KWD: "د.ك",
    BHD: ".د.ب",
    OMR: "﷼",
    JOD: "د.ا",
    LBP: "£",
    EGP: "£",
    GBX: "p",
    Unknown: "",
  };
  if (currency === null || currency === "Unknown") return "";
  return map[currency] ?? currency;
}

export function isUsd(currency: CurrencyCode | null): boolean {
  return currency === "USD";
}

function getSignDisplay(sign: SignDisplay): Intl.NumberFormatOptionsSignDisplay {
  switch (sign) {
    case "always":
      return "always";
    case "never":
      return "never";
    default:
      return "auto";
  }
}

function stableStringify(value: unknown): string {
  return JSON.stringify(value);
}

function isEffectivelyZero(value: number): boolean {
    return value === 0 || Object.is(value, -0) || Math.abs(value) < 1e-9;
}

function getCachedFormatter(
  cache: Map<string, Intl.NumberFormat>,
  key: string,
  locale: string,
  options: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  let formatter = cache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    cache.set(key, formatter);
  }
  return formatter;
}

function resolveDecimals(currency: CurrencyCode | null, decimals?: number): number {
  if (decimals !== undefined) return decimals;
  return minorDigitsFor(currency);
}

export function formatAccountingMoney(
  value: number,
  options?: {
    decimals?: number;
    sign?: SignDisplay;
    compact?: boolean;
  },
): string {
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const opts = options ?? {};
  const decimals = resolveDecimals("USD", opts.decimals);
  const compact = opts.compact ?? false;
  const sign = opts.sign ?? "auto";

  const normalizedValue = isEffectivelyZero(value) ? 0 : value;

  const key = stableStringify({ f: "accounting", compact, decimals, sign });
  const formatter = getCachedFormatter(
    currencyCache,
    key,
    "en-US",
    {
      style: "currency",
      currency: "USD",
      currencyDisplay: "symbol",
      notation: compact ? "compact" : "standard",
      compactDisplay: "short",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: getSignDisplay(sign),
    },
  );

  return formatter.format(normalizedValue);
}

export function formatMarketMoney(
  value: number | null | undefined,
  currency: CurrencyCode | null,
  unit: MoneyUnit,
  options?: {
    decimals?: number;
    minDecimals?: number;
    maxDecimals?: number;
    sign?: SignDisplay;
    compact?: boolean;
  },
): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const opts = options ?? {};
  const normalizedValue = normalizeMoneyValue({ value, currency, unit });
  const defaultDecimals = resolveDecimals(currency, opts.decimals);
  const minDecimals = opts.minDecimals ?? defaultDecimals;
  const maxDecimals = opts.maxDecimals ?? defaultDecimals;
  const compact = opts.compact ?? false;
  const sign = opts.sign ?? "auto";

  const normalized = isEffectivelyZero(normalizedValue) ? 0 : normalizedValue;

  if (currency === null || currency === "Unknown") {
    const key = stableStringify({ f: "marketNone", compact, minDecimals, maxDecimals, sign });
    const formatter = getCachedFormatter(
      currencyCache,
      key,
      "en-US",
      {
        style: "decimal",
        notation: compact ? "compact" : "standard",
        compactDisplay: "short",
        minimumFractionDigits: minDecimals,
        maximumFractionDigits: maxDecimals,
        signDisplay: getSignDisplay(sign),
      },
    );
    return formatter.format(normalized);
  }

  const key = stableStringify({ f: "market", currency, compact, minDecimals, maxDecimals, sign });
  const formatter = getCachedFormatter(
    currencyCache,
    key,
    "en-US",
    {
      style: "currency",
      currency: currency,
      currencyDisplay: "symbol",
      notation: compact ? "compact" : "standard",
      compactDisplay: "short",
      minimumFractionDigits: minDecimals,
      maximumFractionDigits: maxDecimals,
      signDisplay: getSignDisplay(sign),
    },
  );

  return formatter.format(normalized);
}

export function formatTransactionMoney(
  value: number | null | undefined,
  currency: CurrencyCode | null,
  unit: MoneyUnit,
  options?: {
    decimals?: number;
    sign?: SignDisplay;
  },
): string {
  return formatMarketMoney(value, currency, unit, options);
}

export function formatAdaptiveMarketPrice(
  value: number | null | undefined,
  currency: CurrencyCode | null,
  unit: MoneyUnit,
  options?: { sign?: SignDisplay },
): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const opts = options ?? {};
  const sign = opts.sign ?? "auto";
  const normalizedValue = normalizeMoneyValue({ value, currency, unit });

  const abs = Math.abs(normalizedValue);
  let min = 0;
  let max = 10;

  if (abs >= 1) {
    min = 2;
    max = 2;
  } else if (abs >= 0.1) {
    min = 2;
    max = 5;
  } else if (abs >= 0.01) {
    min = 2;
    max = 6;
  } else if (abs >= 0.001) {
    min = 2;
    max = 8;
  } else {
    min = 2;
    max = 10;
  }

  return formatMarketMoney(value, currency, unit, { minDecimals: min, maxDecimals: max, sign, compact: false });
}

export function formatCurrency(
  value: number,
  options?: CurrencyOptions
): string {
  return formatAccountingMoney(value, options);
}

export function formatPercent(
  value: number,
  options?: PercentOptions
): string {
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const opts = options ?? {};
  const decimals = opts.decimals ?? 2;
  const sign = opts.sign ?? "auto";

  const key = stableStringify({
    f: "percent",
    decimals,
    sign,
  });
  let formatter = percentCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      signDisplay: getSignDisplay(sign),
    });
    percentCache.set(key, formatter);
  }

  return formatter.format(value) + "%";
}

export function formatNumber(
  value: number,
  options?: NumberOptions
): string {
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const opts = options ?? {};
  const decimals = opts.decimals;
  const compact = opts.compact ?? false;

  const key = stableStringify({
    f: "number",
    decimals,
    compact,
  });
  let formatter = numberCache.get(key);
  if (!formatter) {
    const fractionOptions: Record<string, number> = {};
    if (decimals !== undefined) {
      fractionOptions.minimumFractionDigits = decimals;
      fractionOptions.maximumFractionDigits = decimals;
    }

    formatter = new Intl.NumberFormat("en-US", {
      notation: compact ? "compact" : "standard",
      compactDisplay: "short",
      ...fractionOptions,
    });
    numberCache.set(key, formatter);
  }

  return formatter.format(value);
}

export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }
  return formatAccountingMoney(value, { decimals: 2 });
}

export function formatShares(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }
  return formatNumber(value, { decimals: 4 });
}

export function formatVolume(
  value: number | null | undefined,
  volumeCurrency: CurrencyCode | null | undefined,
  unit: MoneyUnit,
  options?: NumberOptions,
): string {
  if (value === null || value === undefined || value <= 0) {
    return "—";
  }
  if (volumeCurrency != null) {
    return formatMarketMoney(value, volumeCurrency, unit, options);
  }
  return formatNumber(value, options);
}

export function formatExactVolume(
  value: number | null | undefined,
): string {
  if (value === null || value === undefined || value <= 0) {
    return "—";
  }
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const key = stableStringify({ f: "exactVolume" });
  let formatter = numberCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      notation: "standard",
      maximumFractionDigits: 0,
    });
    numberCache.set(key, formatter);
  }

  return formatter.format(value);
}

export function formatCompact(value: number): string {
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  if (!isEffectivelyZero(value) && Math.abs(value) < 1_000_000) {
    return new Intl.NumberFormat("en-US").format(value);
  }

  const key = stableStringify({ f: "compact" });
  let formatter = numberCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      notation: "compact",
      compactDisplay: "short",
      maximumFractionDigits: 2,
    });
    numberCache.set(key, formatter);
  }

  return formatter.format(value);
}

function getAdaptivePriceKey(min: number, max: number, sign: SignDisplay): string {
  return stableStringify({ f: "adaptivePrice", min, max, sign });
}

export function formatAdaptivePrice(value: number | null | undefined, options?: { sign?: SignDisplay }): string {
  if (value === null || value === undefined) {
    return "—";
  }
  if (Number.isNaN(value) || !Number.isFinite(value)) {
    return String(value);
  }

  const opts = options ?? {};
  const sign = opts.sign ?? "auto";

  const abs = Math.abs(value);
  let min = 0;
  let max = 10;

  if (abs >= 1) {
    min = 2;
    max = 2;
  } else if (abs >= 0.1) {
    min = 0;
    max = 5;
  } else if (abs >= 0.01) {
    min = 0;
    max = 6;
  } else if (abs >= 0.001) {
    min = 0;
    max = 8;
  } else {
    min = 0;
    max = 10;
  }

  const key = getAdaptivePriceKey(min, max, sign);
  let formatter = adaptivePriceCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      currencyDisplay: "symbol",
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      signDisplay: getSignDisplay(sign),
    });
    adaptivePriceCache.set(key, formatter);
  }

  return formatter.format(value);
}
