import { useEffect, useState } from "react";
import { currentMonitor, getCurrentWindow } from "@tauri-apps/api/window";
import { getDashboardWatchlistMoverLimit } from "@/lib/dashboardMoverLimit";

export function useDashboardMoverLimit(): number {
    const [limit, setLimit] = useState<number>(getDashboardWatchlistMoverLimit(0, 0));

    useEffect(() => {
        let cancelled = false;
        const unlisteners: Array<() => void> = [];

        const update = async () => {
            try {
                let width: number | null = null;
                let height: number | null = null;

                try {
                    const monitor = await currentMonitor();
                    if (!cancelled && monitor?.size) {
                        width = monitor.size.width;
                        height = monitor.size.height;
                    }
                } catch {
                    // Not running under Tauri (or monitor unavailable): fall through.
                }

                if (width == null || height == null) {
                    if (typeof window !== "undefined" && window.screen) {
                        width = window.screen.width;
                        height = window.screen.height;
                    }
                }

                if (width != null && height != null) {
                    setLimit(getDashboardWatchlistMoverLimit(width, height));
                }
            } catch (error) {
                console.error("[dashboard-mover-limit] failed to resolve monitor:", error);
            }
        };

        void update();

        let usedTauriListeners = false;
        void (async () => {
            try {
                const currentWindow = getCurrentWindow();
                const onMoved = await currentWindow.onMoved(() => {
                    if (!cancelled) void update();
                });
                if (cancelled) {
                    onMoved();
                    return;
                }
                unlisteners.push(onMoved);
                usedTauriListeners = true;

                const onResized = await currentWindow.onResized(() => {
                    if (!cancelled) void update();
                });
                if (cancelled) {
                    onResized();
                    return;
                }
                unlisteners.push(onResized);

                const onScaleChanged = await currentWindow.onScaleChanged(() => {
                    if (!cancelled) void update();
                });
                if (cancelled) {
                    onScaleChanged();
                    return;
                }
                unlisteners.push(onScaleChanged);
            } catch {
                // Not running under Tauri: fall back to browser resize events.
            }

            if (!cancelled && !usedTauriListeners && typeof window !== "undefined") {
                const handler = () => void update();
                window.addEventListener("resize", handler);
                unlisteners.push(() => window.removeEventListener("resize", handler));
            }
        })();

        return () => {
            cancelled = true;
            for (const unlisten of unlisteners) {
                try {
                    unlisten();
                } catch {
                    // ignore
                }
            }
        };
    }, []);

    return limit;
}
