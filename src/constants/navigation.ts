import { House, ChartPie, Bookmark, Activity, Timeline, ChartNoAxesCombined } from "lucide-react";
import type { AppPage } from "@/types";

export const navSections = [
    {
        label: "Portfolio",
        items: [
            { label: "Dashboard", icon: House, page: "dashboard" as AppPage },
            { label: "Allocation", icon: ChartPie, page: "allocation" as AppPage },
            { label: "Performance", icon: Activity, page: "performance" as AppPage },
            { label: "Watchlist", icon: Bookmark, page: "watchlist" as AppPage },
            { label: "Graph Comparison", icon: ChartNoAxesCombined, page: "graph_comparison" as AppPage },
            { label: "Transactions", icon: Timeline, page: "transactions" as AppPage },
        ],
    },
];

export const changeColorClasses = {
    positive: "text-emerald-500",
    negative: "text-rose-500",
    neutral: "text-zinc-400",
};
