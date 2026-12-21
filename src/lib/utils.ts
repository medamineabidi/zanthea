import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

export function getAssetIdentityKey(asset: {
    ticker?: string;
    provider?: string;
    providerId?: string;
    provider_id?: string;
    assetType?: string;
    asset_type?: string;
    type?: string;
}): string {
    const provider = asset.provider || asset.provider_id || "";
    const providerId = asset.providerId || asset.provider_id || "";
    const assetType = asset.assetType || asset.asset_type || asset.type || "";
    return `${provider}:${providerId}:${asset.ticker || ""}:${assetType}`;
}

export function formatAssetIdentity(asset: {
    ticker?: string;
    name?: string;
    asset_type?: string;
    type?: string;
    exchange?: string | null;
    assetType?: string;
}) {
    const ticker = asset.ticker || "";
    const assetType = asset.asset_type || asset.type || asset.assetType || "";
    const exchange = asset.exchange?.trim();

    let canonicalName = asset.name || ticker;
    if (canonicalName) {
        canonicalName = normalizeDisplayName(canonicalName);
    }

    const displayExchange = formatExchangeName(exchange ?? null);

    const typeParts = [assetType];
    if (displayExchange) {
        typeParts.push(displayExchange);
    }
    const typeLine = typeParts.join(" • ");

    return { ticker, canonicalName, assetType, exchange: displayExchange, primary: canonicalName, secondary: ticker, tertiary: typeLine };
}

export function normalizeDisplayName(name: string): string {
    let s = name.trim();

    // Expand obvious issuer abbreviations before any casing logic
    s = expandIssuerAbbreviations(s);

    // Remove known suffixes first (before any casing logic)
    s = s
        .replace(" -CDR", "")
        .replace("-CDR", "")
        .replace(" ORD", "")
        .replace("-ORD", "")
        .replace(" OR", "")
        .replace(" -CL A", " Class A")
        .replace(" -CL B", " Class B")
        .replace(" -CL C", " Class C")
        .replace(" -CL D", " Class D")
        .replace(" CL A", " Class A")
        .replace(" CL B", " Class B")
        .replace(" CL C", " Class C")
        .replace(" CL D", " Class D");

    // Remove trailing informal country tags
    s = removeTrailingCountryTag(s);

    // If the name already contains lowercase letters, assume it's already
    // reasonably formatted and return it as-is.
    if (/[a-z]/.test(s)) {
        return s;
    }

    // Remove trailing periods that aren't part of an abbreviation
    while (s.endsWith('.') && !isKnownAbbrevWithPeriod(s)) {
        s = s.slice(0, -1).trim();
    }

    // Replace common all-caps words with proper casing
    const words = s.split(/\s+/).map(w => fixWord(w)).join(" ");

    return words;
}

export function normalizeExchange(exchange: string | null | undefined): string | null {
    if (!exchange?.trim()) return null;

    const value = exchange.trim();

    if (/^NASDAQ\s+NMS\b/i.test(value)) return "NASDAQ";

    return value
        .replace(/\s*-\s*GLOBAL SELECT MARKET$/i, "")
        .replace(/\s*-\s*GLOBAL MARKET$/i, "")
        .trim();
}

const EXCHANGE_DISPLAY_MAP: Readonly<Record<string, string>> = {
    "NASDAQ": "NASDAQ",
    "NASDAQ NMS": "NASDAQ",
    "NASDAQ NMS - GLOBAL MARKET": "NASDAQ",
    "NASDAQ NMS - GLOBAL SELECT MARKET": "NASDAQ",
    "XNAS": "NASDAQ",
    "XNYS": "NYSE",
    "NEW YORK STOCK EXCHANGE, INC.": "NYSE",
    "NEW YORK STOCK EXCHANGE": "NYSE",
    "NYSE": "NYSE",
    "NYSE ARCA": "NYSE Arca",
    "NYSEAMERICAN": "NYSE American",
    "NYSEARCA": "NYSE Arca",
    "AMEX": "AMEX",
    "ARCA": "NYSE Arca",
    "BATS": "BATS",
    "IEX": "IEX",
    "LONDON STOCK EXCHANGE": "London Stock Exchange",
    "LSE": "LSE",
    "XLON": "LSE",
    "OSLO BORS ASA": "Oslo Børs",
    "OSLO BORSE": "Oslo Børs",
    "XOSL": "Oslo Børs",
    "OL": "OL",
    "EURONEXT AMSTERDAM": "Euronext Amsterdam",
    "XAMS": "Euronext Amsterdam",
    "AS": "AS",
    "EURONEXT PARIS": "Euronext Paris",
    "PARIS": "Euronext Paris",
    "PA": "Paris",
    "EURONEXT LISBON": "Euronext Lisbon",
    "LS": "Lisbon",
    "EURONEXT BRUSSELS": "Euronext Brussels",
    "BR": "Brussels",
    "EURONEXT DUBLIN": "Euronext Dublin",
    "IR": "Dublin",
    "XETRA": "Xetra",
    "XETR": "Xetra",
    "FRANKFURT": "Frankfurt",
    "DEUTSCHE BOERSE": "Frankfurt",
    "DE": "Frankfurt",
    "F": "Frankfurt",
    "TOKYO STOCK EXCHANGE": "Tokyo Stock Exchange",
    "T": "Tokyo",
    "TSX": "Toronto Stock Exchange",
    "TO": "Toronto",
    "TSX VENTURE": "TSX Venture",
    "V": "TSX Venture",
    "SYDNEY": "Sydney",
    "S": "Sydney",
    "HONG KONG": "Hong Kong",
    "HK": "Hong Kong",
    "SINGAPORE": "Singapore",
    "SI": "Singapore",
    "DUSSELDORF": "Düsseldorf",
    "DU": "Düsseldorf",
    "HAMBURG": "Hamburg",
    "HM": "Hamburg",
    "BERLIN": "Berlin",
    "BE": "Berlin",
    "HANNOVER": "Hannover",
    "HA": "Hannover",
    "STUTTGART": "Stuttgart",
    "SG": "Stuttgart",
    "MUNICH": "Munich",
    "M": "Munich",
    "COPENHAGEN": "Copenhagen",
    "KOPENHAGEN": "Copenhagen",
    "DK": "Copenhagen",
    "STOCKHOLM": "Stockholm",
    "STOCKHOLMS BÖRSA": "Stockholm",
    "SE": "Stockholm",
    "US": "US",
    "CCCAGG": "CCCAGG",
    "COINCAP": "CoinCap",
};

export function formatExchangeName(exchange: string | null | undefined): string | null {
    if (!exchange?.trim()) return null;
    const value = exchange.trim();
    if (EXCHANGE_DISPLAY_MAP[value]) return EXCHANGE_DISPLAY_MAP[value];
    const upper = value.toUpperCase();
    if (EXCHANGE_DISPLAY_MAP[upper]) return EXCHANGE_DISPLAY_MAP[upper];
    return value;
}

function expandIssuerAbbreviations(name: string): string {
    // Expand obvious issuer abbreviations at the start of the name
    // Only expand when the abbreviation is clearly a standalone issuer prefix
    if (/^Ss\s+/i.test(name)) {
        return name.replace(/^Ss\s+/i, "State Street ");
    }
    if (/^SS\s+/i.test(name)) {
        return name.replace(/^SS\s+/i, "State Street ");
    }
    return name;
}

function removeTrailingCountryTag(name: string): string {
    // Remove trailing informal country markers that are clearly metadata
    // accidentally embedded in the name. Only remove when the tag is
    // separated by a space and is exactly a 2-letter country code.
    const countryTagPattern = /\s+(Us|uk|Au|NZ|CA|DE|FR|JP|CN|HK|SG|IN|BR|MX|ES|IT|NL|SE|NO|DK|FI|PL|BE|AT|PT|IE|LU|CH|GR|CZ|HU|RO|BG|HR|SK|SI|LT|LV|EE|CY|MT|IS|LI|MC|SM|VA|AD|GE|AM|AZ|BY|KZ|KG|MD|RU|TJ|TM|UZ|UA|XK|BA|RS|ME|MK|AL|GR|CY)$/i;
    return name.replace(countryTagPattern, "");
}

const PRESERVE_UPPERCASE = new Set([
    "SPDR", "QQQ", "VOO", "IVV", "VTI", "VEA", "VWO", "IWM", "ARKK", "DIA", "EEM", "AGG", "TLT",
    "VUG", "VTV", "VXUS", "BND", "LQD", "HYG", "TIP", "MUB", "IEF", "SHY", "SHV",
    "BIL", "SGOV", "FLOT", "PZA", "FNB", "FDL", "FDN", "SOXX", "SMH", "XBI",
    "ETF", "ETN", "ETP", "NAV", "AUM", "IPO", "ESG", "REIT", "YTD", "MTD", "QTD",
    "XAU", "XAG", "WTI", "BRENT", "NATGAS",
    "YTM", "YTC", "SEC", "FINRA", "NYSE", "NASDAQ", "AMEX", "ARCA", "BATS", "IEX",
    "CFTC", "IRS", "FED", "ECB", "BOE", "BOJ", "PBOC", "IMF", "WTO", "GDP", "CPI",
    "PPI", "PMI", "ISM", "NFP", "FOMC", "OPEC", "EIA", "API",
    "ADR", "CEF", "GDR", "MLP", "BDC", "SPAC",
]);

function isKnownAbbrevWithPeriod(s: string): boolean {
    const upper = s.toUpperCase();
    return upper.endsWith("INC.")
        || upper.endsWith("CORP.")
        || upper.endsWith("LTD.")
        || upper.endsWith("CO.")
        || upper.endsWith("LLC.")
        || upper.endsWith("LP.")
        || upper.endsWith("PLC.")
        || upper.endsWith("AG.")
        || upper.endsWith("SA.")
        || upper.endsWith("GMBH.")
        || upper.endsWith("BV.")
        || upper.endsWith("NV.")
        || upper.endsWith("OYJ.")
        || upper.endsWith("AB.")
        || upper.endsWith("AS.")
        || upper.endsWith("SAS.")
        || upper.endsWith("SPA.")
        || upper.endsWith("SE.")
        || upper.endsWith("OY.")
        || upper.endsWith("KG.")
        || upper.endsWith("KK.")
        || upper.endsWith("LLP.")
        || upper.endsWith("PLLC.")
        || upper.endsWith("PC.")
        || upper.endsWith("PA.")
        || upper.endsWith("DOO.")
        || upper.endsWith("AD.")
        || upper.endsWith("AE.")
        || upper.endsWith("OOO.")
        || upper.endsWith("ZAO.")
        || upper.endsWith("JSC.")
        || upper.endsWith("PJSC.");
}

function fixWord(word: string): string {
    const upper = word.toUpperCase();
    const clean = word.replace(/\.$/, "");

    if (PRESERVE_UPPERCASE.has(upper)) {
        return word;
    }

    if (upper === "INC" || upper === "INC.") return "Inc.";
    if (upper === "CORP" || upper === "CORP.") return "Corp.";
    if (upper === "LTD" || upper === "LTD.") return "Ltd.";
    if (upper === "CO" || upper === "CO.") return "Co.";
    if (upper === "LLC" || upper === "LLC.") return "LLC.";
    if (upper === "LP" || upper === "LP.") return "LP.";
    if (upper === "PLC" || upper === "PLC.") return "PLC.";
    if (upper === "AG" || upper === "AG.") return "AG.";
    if (upper === "SA" || upper === "SA.") return "SA.";
    if (upper === "GMBH" || upper === "GMBH.") return "GmbH.";
    if (upper === "BV" || upper === "BV.") return "BV.";
    if (upper === "NV" || upper === "NV.") return "NV.";
    if (upper === "OYJ" || upper === "OYJ.") return "OYJ.";
    if (upper === "AB" || upper === "AB.") return "AB.";
    if (upper === "AS" || upper === "AS.") return "AS.";
    if (upper === "SAS" || upper === "SAS.") return "SAS.";
    if (upper === "SPA" || upper === "SPA.") return "SPA.";
    if (upper === "SE" || upper === "SE.") return "SE.";
    if (upper === "OY" || upper === "OY.") return "OY.";
    if (upper === "KG" || upper === "KG.") return "KG.";
    if (upper === "KK" || upper === "KK.") return "KK.";
    if (upper === "LLP" || upper === "LLP.") return "LLP.";
    if (upper === "PLLC" || upper === "PLLC.") return "PLLC.";
    if (upper === "PC" || upper === "PC.") return "PC.";
    if (upper === "PA" || upper === "PA.") return "PA.";
    if (upper === "DOO" || upper === "DOO.") return "DOO.";
    if (upper === "AD" || upper === "AD.") return "AD.";
    if (upper === "AE" || upper === "AE.") return "AE.";
    if (upper === "OOO" || upper === "OOO.") return "OOO.";
    if (upper === "ZAO" || upper === "ZAO.") return "ZAO.";
    if (upper === "JSC" || upper === "JSC.") return "JSC.";
    if (upper === "PJSC" || upper === "PJSC.") return "PJSC.";

    // Common abbreviations
    switch (upper) {
        case "TECHN": return "Technologies";
        case "TECH": return "Technology";
        case "INTL": return "International";
        case "SVCS": return "Services";
        case "HLDGS": return "Holdings";
        case "PTY": return "Proprietary";
        case "GRP": return "Group";
        case "BANCORP": return "Bancorp";
        case "MGMT": return "Management";
        case "INV": case "INVS": return "Investments";
        case "BK": return "Bank";
        case "SYS": return "Systems";
        case "MFG": return "Manufacturing";
        case "PRODS": return "Products";
        case "CHEM": return "Chemicals";
        case "PHARM": return "Pharmaceuticals";
        case "LABS": return "Laboratories";
        case "INST": return "Institute";
        case "FOUND": return "Foundation";
        case "EDU": return "Education";
        case "UNIV": return "University";
        case "COLL": return "College";
        case "SCH": return "School";
        case "HOSP": return "Hospital";
        case "MED": return "Medical";
        case "HLTH": return "Health";
        case "ENRG": case "NRG": return "Energy";
        case "PWR": return "Power";
        case "UTIL": return "Utilities";
        case "TELECOM": return "Telecommunications";
        case "COMM": return "Communications";
        case "ENT": return "Entertainment";
        case "HOTEL": return "Hotels";
        case "RES": return "Resorts";
        case "REST": return "Restaurants";
        case "BEV": return "Beverages";
        case "AGRI": return "Agriculture";
        case "FARM": return "Farming";
        case "MIN": return "Mining";
        case "METALS": return "Metals";
        case "STEEL": return "Steel";
        case "CONST": return "Construction";
        case "BLDG": return "Building";
        case "REALTY": return "Realty";
        case "PROP": return "Properties";
        case "EST": return "Estate";
        case "DEV": return "Development";
        case "CAP": return "Capital";
        case "FIN": return "Financial";
        case "SEC": return "Securities";
        case "INSU": return "Insurance";
        case "REINS": return "Reinsurance";
        case "ADV": return "Advisors";
        case "CONS": return "Consulting";
        case "DIGITAL": return "Digital";
        case "INFO": return "Information";
        case "CLOUD": return "Cloud";
        case "SOFT": return "Software";
        case "HARD": return "Hardware";
        case "ELEC": return "Electronics";
        case "SEMI": return "Semiconductor";
        case "NET": return "Network";
        case "WEB": return "Web";
        case "MOBILE": return "Mobile";
        case "APP": return "Application";
        case "GAME": return "Gaming";
        case "ENTERTAIN": return "Entertainment";
        case "STUDIO": return "Studio";
        case "MUSIC": return "Music";
        case "ART": return "Art";
        case "DESIGN": return "Design";
        case "FASH": return "Fashion";
        case "APPAREL": return "Apparel";
        case "FOOT": return "Footwear";
        case "SPORT": return "Sports";
        case "FIT": return "Fitness";
        case "AUTO": return "Automotive";
        case "MOTOR": return "Motors";
        case "AIR": return "Air";
        case "SPACE": return "Space";
        case "DEF": return "Defense";
        case "AERO": return "Aerospace";
        case "MARITIME": return "Maritime";
        case "SHIP": return "Shipping";
        case "LOGISTICS": return "Logistics";
        case "TRANS": return "Transportation";
        case "RAIL": return "Rail";
        case "TRUCK": return "Trucking";
        case "DELIVERY": return "Delivery";
        case "COURIER": return "Courier";
        case "POST": return "Postal";
        case "MAIL": return "Mail";
        case "PACKAGE": return "Package";
        case "STORAGE": return "Storage";
        case "WAREHOUSE": return "Warehouse";
        case "DIST": return "Distribution";
        case "WHOLESALE": return "Wholesale";
        case "RETAIL": return "Retail";
        case "DIRECT": return "Direct";
        case "ORDER": return "Order";
        case "FULFILLMENT": return "Fulfillment";
        default: {
            // If the word is all uppercase and longer than 1 char, title-case it
            if (clean.length > 1 && clean === clean.toUpperCase() && /^[A-Z]+$/.test(clean)) {
                return clean.charAt(0) + clean.slice(1).toLowerCase();
            }
            return clean;
        }
    }
}

export const TYPE_COLORS: Record<string, string> = {
  Crypto: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  Stock: "border-blue-500/30 bg-blue-500/10 text-blue-300",
  ETF: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  Commodity: "border-purple-500/30 bg-purple-500/10 text-purple-300",
  Other: "border-zinc-500/30 bg-zinc-500/10 text-zinc-300",
};

export const TYPE_HEX_COLORS: Record<string, string> = {
  Crypto: "#FBBF24",
  Stock: "#60A5FA",
  ETF: "#34D399",
  Commodity: "#A78BFA",
  Other: "#AB8A5D",
};

export function getAssetTypeColorHex(assetType?: string): string {
  const normalized = (assetType || "").trim();
  return TYPE_HEX_COLORS[normalized] || TYPE_HEX_COLORS.Other;
}

export const TYPE_INDICATOR_COLORS: Record<string, string> = {
  Crypto: "border-l-amber-400",
  Stock: "border-l-blue-400",
  ETF: "border-l-emerald-400",
  Commodity: "border-l-purple-400",
  Other: "border-l-zinc-500",
};

export const TYPE_INDICATOR_HOVER: Record<string, string> = {
  Crypto: "hover:bg-amber-500/[0.04] hover:border-l-amber-500/40",
  Stock: "hover:bg-blue-500/[0.04] hover:border-l-blue-500/40",
  ETF: "hover:bg-emerald-500/[0.04] hover:border-l-emerald-500/40",
  Commodity: "hover:bg-purple-500/[0.04] hover:border-l-purple-500/40",
  Other: "hover:bg-zinc-500/[0.04] hover:border-l-zinc-500/40",
};

export const TYPE_INDICATOR_SELECTED: Record<string, string> = {
  Crypto: "bg-amber-500/[0.06]",
  Stock: "bg-blue-500/[0.06]",
  ETF: "bg-emerald-500/[0.06]",
  Commodity: "bg-purple-500/[0.06]",
  Other: "bg-zinc-500/[0.06]",
};

export const SELECTOR_TRIGGER_ACTIVE_CLASS = "border-[#AB8A5D]/50 bg-[#AB8A5D]/10 text-[#AB8A5D]";
export const SELECTOR_TRIGGER_INACTIVE_CLASS = "border-zinc-800/60 bg-zinc-900/80 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700";
export const SELECTOR_CHEVRON_OPEN_CLASS = "rotate-180";
export const SELECTOR_CHEVRON_CLOSED_CLASS = "rotate-0";

export function getAssetTypeIndicatorColor(assetType?: string): string {
  const normalized = (assetType || "").trim();
  return TYPE_INDICATOR_COLORS[normalized] || TYPE_INDICATOR_COLORS.Other;
}

export function getAssetTypeHoverClasses(assetType?: string): string {
  const normalized = (assetType || "").trim();
  return TYPE_INDICATOR_HOVER[normalized] || TYPE_INDICATOR_HOVER.Other;
}

export function getAssetTypeSelectedClasses(assetType?: string): string {
  const normalized = (assetType || "").trim();
  return TYPE_INDICATOR_SELECTED[normalized] || TYPE_INDICATOR_SELECTED.Other;
}

export function getSelectorTriggerClasses(isOpen: boolean): string {
  return isOpen ? SELECTOR_TRIGGER_ACTIVE_CLASS : SELECTOR_TRIGGER_INACTIVE_CLASS;
}

export function getSelectorChevronClasses(isOpen: boolean): string {
  return isOpen ? SELECTOR_CHEVRON_OPEN_CLASS : SELECTOR_CHEVRON_CLOSED_CLASS;
}

