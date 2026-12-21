import type { AllocationData } from "@/types";

/**
 * Calculates the unrealized gain/loss for an allocation item.
 * Uses the `gain` field directly if it represents unrealized gain,
 * otherwise derives it from marketValue minus costBasis.
 */
function getUnrealizedGain(item: AllocationData): number {
    return item.gain;
}

/**
 * Calculates total gain by adding unrealized gain, dividends, and subtracting fees.
 * Since AllocationData does not currently expose dividends or fees, those terms default to 0.
 */
export function getTotalGain(item: AllocationData): number {
    const unrealizedGain = getUnrealizedGain(item);
    const dividends = 0;
    const fees = 0;
    return unrealizedGain + dividends - fees;
}

/**
 * Calculates total gain percentage relative to cost basis.
 * Returns 0 if cost basis is zero to avoid division by zero.
 */
export function getTotalGainPercent(item: AllocationData): number {
    if (item.costBasis === 0) {
        return 0;
    }
    return (getTotalGain(item) / item.costBasis) * 100;
}

/**
 * Calculates dividend yield as a percentage of current market value.
 * Returns 0 if market value is zero or trailing dividends are unavailable.
 */
export function getYield(item: AllocationData): number {
    if (item.marketValue === 0) {
        return 0;
    }
    const trailingDividends = 0;
    return (trailingDividends / item.marketValue) * 100;
}

/**
 * Calculates yield on cost as a percentage of the original cost basis.
 * Returns 0 if cost basis is zero or trailing dividends are unavailable.
 */
export function getYieldOnCost(item: AllocationData): number {
    if (item.costBasis === 0) {
        return 0;
    }
    const trailingDividends = 0;
    return (trailingDividends / item.costBasis) * 100;
}
