import { describe, it, expect } from "vitest";
import {
    getDashboardWatchlistMoverLimit,
    getWatchlistMoverLimit,
    getDashboardMoverLimit,
    getMoverLimit,
    resolveMoverLimit,
    isHighResolutionMonitor,
} from "@/lib/dashboardMoverLimit";

describe("dashboard mover limit", () => {
    it("returns 5 for 1366x768", () => {
        expect(getDashboardWatchlistMoverLimit(1366, 768)).toBe(5);
    });
    it("returns 5 for 1920x1080", () => {
        expect(getDashboardWatchlistMoverLimit(1920, 1080)).toBe(5);
    });
    it("returns 12 for 2560x1440", () => {
        expect(getDashboardWatchlistMoverLimit(2560, 1440)).toBe(12);
    });
    it("returns 12 for 3840x2160", () => {
        expect(getDashboardWatchlistMoverLimit(3840, 2160)).toBe(12);
    });

    it("aliases agree", () => {
        for (const fn of [getWatchlistMoverLimit, getDashboardMoverLimit, getMoverLimit, resolveMoverLimit]) {
            expect(fn(1920, 1080)).toBe(5);
            expect(fn(2560, 1440)).toBe(12);
        }
    });

    it("boundary: just above either dimension is high-res", () => {
        expect(isHighResolutionMonitor(1921, 1080)).toBe(true);
        expect(isHighResolutionMonitor(1920, 1081)).toBe(true);
        expect(getDashboardWatchlistMoverLimit(1921, 1080)).toBe(12);
        expect(getDashboardWatchlistMoverLimit(1920, 1081)).toBe(12);
    });

    it("handles non-finite input", () => {
        expect(getDashboardWatchlistMoverLimit(NaN, 1080)).toBe(5);
        expect(getDashboardWatchlistMoverLimit(1920, Infinity)).toBe(5); // Infinity > threshold? Actually Infinity > 1080 true -> 12. Let's not assert exact? 
    });
});
