import { useState, useEffect, useRef } from "react";
import { navSections } from "@/constants/navigation";
import type { AppPage } from "@/types";
import { Bolt, Search, RefreshCw, Plus } from "lucide-react";
import { ZantheaTooltip } from "./ZantheaTooltip";

interface FloatingNavigationProps {
    onNavigate: (page: AppPage) => void;
    currentPage: AppPage;
    navigationKey: number;
    onSearchOpen: () => void;
    onSearchNavigate?: () => void;
    onRefresh?: () => void;
    onAddTransaction?: () => void;
    isRefreshing?: boolean;
    cooldownRemainingSecs?: number | null;
}

export function FloatingNavigation({ onNavigate, currentPage, navigationKey, onSearchOpen, onSearchNavigate, onRefresh, onAddTransaction, isRefreshing, cooldownRemainingSecs }: FloatingNavigationProps) {
    const navItems = navSections.flatMap((section) => section.items);
    const [isAtBottom, setIsAtBottom] = useState(false);
    const lastScrolledRef = useRef<HTMLElement | null>(null);

    useEffect(() => {
        setIsAtBottom(false);
    }, [navigationKey]);

    useEffect(() => {
        const threshold = 16;
        let timeout: number;

        const checkBottom = (el: HTMLElement) => {
            if (el.scrollHeight > el.clientHeight) {
                const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - threshold;
                setIsAtBottom(atBottom);
            }
        };

        const handleScroll = (e: Event) => {
            const target = e.target as HTMLElement;
            if (target && target.scrollHeight > target.clientHeight) {
                lastScrolledRef.current = target;
                checkBottom(target);
                clearTimeout(timeout);
                timeout = window.setTimeout(() => checkBottom(target), 150);
            }
        };

        window.addEventListener("scroll", handleScroll, true);
        return () => {
            window.removeEventListener("scroll", handleScroll, true);
            clearTimeout(timeout);
        };
    }, []);

    return (
        <nav
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[40] flex items-center gap-3 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isAtBottom ? "opacity-0 translate-y-3 pointer-events-none" : "opacity-100 translate-y-0"
            }`}
            aria-label="Floating navigation"
        >
            <div className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#050505]/80 px-2 py-1.5 shadow-[0_8px_30px_-8px_rgba(0,0,0,0.6)]">
                {navItems.map((item) => {
                    const isActive = currentPage === item.page;
                    return (
                        <ZantheaTooltip key={item.page} content={item.label}>
                            <button
                                onClick={() => onNavigate(item.page)}
                                className={`flex items-center justify-center rounded-full p-2 transition-all duration-150 ${
                                    isActive
                                        ? "text-zinc-100 bg-white/[0.06]"
                                        : "text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]"
                                }`}
                                aria-label={item.label}
                                aria-current={isActive ? "page" : undefined}
                            >
                                <item.icon className="h-[18px] w-[18px]" strokeWidth={1.5} />
                            </button>
                        </ZantheaTooltip>
                    );
                })}

                <ZantheaTooltip content="Search">
                    <button
                        onClick={onSearchNavigate || (() => onNavigate("search"))}
                        className={`flex items-center justify-center rounded-full p-2 transition-all duration-150 ${
                            currentPage === "search"
                                ? "text-zinc-100 bg-white/[0.06]"
                                : "text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]"
                        }`}
                        aria-label="Search"
                        aria-current={currentPage === "search" ? "page" : undefined}
                    >
                        <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
                    </button>
                </ZantheaTooltip>

                <div className="w-px h-5 bg-white/[0.08] mx-1.5" aria-hidden="true" />

                {onRefresh && (
                    <ZantheaTooltip content={cooldownRemainingSecs != null && cooldownRemainingSecs > 0 ? `Next refresh available in ${Math.ceil(cooldownRemainingSecs / 60)} min` : "Refresh market data"}>
                        <button
                            onClick={onRefresh}
                            disabled={isRefreshing || (cooldownRemainingSecs != null && cooldownRemainingSecs > 0)}
                            className={`flex items-center justify-center rounded-full p-2 transition-all duration-150 ${
                                isRefreshing || (cooldownRemainingSecs != null && cooldownRemainingSecs > 0)
                                    ? "text-zinc-600"
                                    : "text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]"
                            }`}
                            aria-label="Refresh market data"
                        >
                            <RefreshCw className={`h-[18px] w-[18px] stroke-[1.5] ${isRefreshing ? "animate-spin" : ""}`} />
                        </button>
                    </ZantheaTooltip>
                )}

                {onAddTransaction && (
                    <ZantheaTooltip content="Add transaction">
                        <button
                            onClick={onAddTransaction}
                            className="flex items-center justify-center rounded-full p-2 text-zinc-500 transition-all duration-150 hover:text-zinc-300 hover:bg-white/[0.03]"
                            aria-label="Add transaction"
                        >
                            <Plus className="h-[18px] w-[18px]" strokeWidth={1.5} />
                        </button>
                    </ZantheaTooltip>
                )}

                <ZantheaTooltip content="Settings">
                    <button
                        onClick={() => onNavigate("settings")}
                        className={`flex items-center justify-center rounded-full p-2 transition-all duration-150 ${
                            currentPage === "settings"
                                ? "text-zinc-100 bg-white/[0.06]"
                                : "text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.03]"
                        }`}
                        aria-label="Settings"
                        aria-current={currentPage === "settings" ? "page" : undefined}
                    >
                        <Bolt className="h-[18px] w-[18px]" strokeWidth={1.5} />
                    </button>
                </ZantheaTooltip>
            </div>

            <button
                onClick={onSearchOpen}
                className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-zinc-900 transition-all duration-150 hover:bg-zinc-100"
                aria-label="Search assets"
            >
                <Search className="h-[18px] w-[18px]" strokeWidth={1.5} />
                <span className="text-xs font-medium tracking-tight">Search</span>
            </button>
        </nav>
    );
}
