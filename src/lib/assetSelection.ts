import type { SearchableAsset } from "../types";
import type { SuggestedAsset } from "@/components/DashboardEmptyState";

export const ASSET_TYPE_PRIORITY: Record<string, number> = {
    Stock: 5,
    ETF: 4,
    Commodity: 3,
    Crypto: 1,
    Other: 0,
};

export function selectCanonicalAsset(
    results: SearchableAsset[],
    suggested: SuggestedAsset,
): SearchableAsset | undefined {
    if (results.length === 0) return undefined;

    const tickerUpper = suggested.ticker.toUpperCase();
    const sameTicker = results.filter(
        (r) => r.ticker?.toUpperCase() === tickerUpper,
    );
    if (sameTicker.length === 0) return undefined;

    const sameType = sameTicker.find(
        (r) => r.type === suggested.type,
    );
    if (sameType) return sameType;

    const byPriority = sameTicker
        .map((r) => ({ asset: r, priority: ASSET_TYPE_PRIORITY[r.type] ?? 0 }))
        .sort((a, b) => b.priority - a.priority);

    if (byPriority.length > 0) {
        return byPriority[0].asset;
    }
    return undefined;
}
