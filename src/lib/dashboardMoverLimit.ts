// Resolution-to-limit mapping for the Dashboard sidebar Watchlist Movers section.
// Based on the physical monitor resolution (not the logical webview size).

export const DASHBOARD_WATCHLIST_MOVER_LIMIT_LOW = 5;
export const DASHBOARD_WATCHLIST_MOVER_LIMIT_HIGH = 13;

export const HIGH_RESOLUTION_THRESHOLD_WIDTH = 1920;
export const HIGH_RESOLUTION_THRESHOLD_HEIGHT = 1080;

export function isHighResolutionMonitor(width: number, height: number): boolean {
    if (!Number.isFinite(width) || !Number.isFinite(height)) return false;
    return width > HIGH_RESOLUTION_THRESHOLD_WIDTH || height > HIGH_RESOLUTION_THRESHOLD_HEIGHT;
}

export function getDashboardWatchlistMoverLimit(width: number, height: number): number {
    return isHighResolutionMonitor(width, height)
        ? DASHBOARD_WATCHLIST_MOVER_LIMIT_HIGH
        : DASHBOARD_WATCHLIST_MOVER_LIMIT_LOW;
}

// Convenience aliases for compatibility with alternate naming.
export const getWatchlistMoverLimit = getDashboardWatchlistMoverLimit;
export const getDashboardMoverLimit = getDashboardWatchlistMoverLimit;
export const getMoverLimit = getDashboardWatchlistMoverLimit;
export const resolveMoverLimit = getDashboardWatchlistMoverLimit;
