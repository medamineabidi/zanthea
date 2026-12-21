import { useState } from "react";
import { ArrowLeftRight, Search, RefreshCw, Settings } from "lucide-react";
import Scroll from "@/components/Scroll";
import { Divider } from "@/components/shared/Divider";
import { FallbackAvatar } from "@/components/shared/FallbackAvatar";
import { navSections } from "@/constants/navigation";
import { useProfile } from "@/context/ProfileContext";
import type { AppPage } from "@/types";

interface SidebarProps {
    onNewTransaction: () => void;
    onSearchOpen: () => void;
    onRefresh: () => Promise<void> | void;
    onNavigate: (page: AppPage) => void;
    currentPage: AppPage;
    onLogout: () => void;
}

export function Sidebar({
                            onNewTransaction,
                            onSearchOpen,
                            onRefresh,
                            onNavigate,
                            currentPage,
                            onLogout,
                        }: SidebarProps) {
    const [isRefreshing, setIsRefreshing] = useState(false);
    const { profile, avatarUrl, clearAvatar } = useProfile();
    const username = profile?.username ?? "Guest";

    async function handleRefresh() {
        if (isRefreshing) return;
        setIsRefreshing(true);
        try {
            await onRefresh();
        } finally {
            setTimeout(() => setIsRefreshing(false), 400);
        }
    }
    return (
        <aside className="zanthea-structural-glass hidden w-[300px] shrink-0 lg:flex lg:flex-col relative">
            <Divider vertical />
            <div className="px-6 py-4">
                <button
                    onClick={() => onNavigate("settings")}
                    className="group flex h-16 w-full items-center gap-3 rounded-xl border border-white/5 bg-zinc-900/60 px-3 transition-all duration-300 hover:border-teal-400/20 hover:bg-zinc-900 hover:shadow-[0_8px_30px_-12px_rgba(20,184,166,0.3)]"
                >
                    <div className="relative shrink-0">
                        <div className="rounded-full bg-gradient-to-br from-teal-400 via-cyan-400/50 to-transparent p-[2px]">
                            {avatarUrl ? (
                                <img
                                    src={avatarUrl}
                                    alt={username}
                                    onError={clearAvatar}
                                    className="h-10 w-10 rounded-full object-cover object-center aspect-square bg-zinc-950"
                                />
                            ) : (
                                <FallbackAvatar username={profile?.username} size={40} />
                            )}
                        </div>

                        <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border border-zinc-950 bg-emerald-400" />
                    </div>

                    <div className="min-w-0 flex-1 text-left">
                        <p
                            className="truncate font-ui text-sm font-normal text-zinc-100"
                            title={username}
                        >
                            {username}
                        </p>

                        <p className="mt-0.5 text-xs text-zinc-500">
                            Portfolio Synced
                        </p>
                    </div>

                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        className="h-4 w-4 text-zinc-600 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-teal-300"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9 5l7 7-7 7"
                        />
                    </svg>
                </button>
            </div>
            <Divider />

            <div className="p-5">
                <div className="flex overflow-hidden rounded-xl border border-zinc-800">
                    <button
                        onClick={() => onNewTransaction()}
                         className="flex flex-1 flex-col items-center gap-1 border-r border-zinc-800 bg-teal-500/[0.08] py-2.5 font-ui text-[11px] text-teal-200 transition-colors duration-200 hover:bg-teal-500/[0.14] hover:text-teal-100"
                    >
                        <ArrowLeftRight className="h-4 w-4" strokeWidth={2.25} />
                        New
                    </button>

                    <button
                        onClick={onSearchOpen}
                         className="flex flex-1 flex-col items-center gap-1 border-r border-zinc-800 bg-transparent py-2.5 font-ui text-[11px] text-zinc-500 transition-colors duration-200 hover:bg-zinc-900 hover:text-zinc-200"
                    >
                        <Search className="h-4 w-4" strokeWidth={2.25} />
                        Search
                    </button>

                    <button
                        onClick={handleRefresh}
                        disabled={isRefreshing}
                        className="flex flex-1 flex-col items-center gap-1 bg-blue-500/[0.08] py-2.5 font-ui text-[11px] text-blue-200 transition-colors duration-200 hover:bg-blue-500/[0.14] hover:text-blue-100 disabled:opacity-60"
                    >
                        <RefreshCw
                            className={`h-4 w-4 transition-transform duration-500 ${isRefreshing ? "animate-spin text-blue-300" : ""}`}
                            strokeWidth={2.25}
                        />
                        Refresh
                    </button>
                </div>
            </div>

            <Scroll className="flex-1 min-h-0">
                {navSections.map((section) => (
                    <div key={section.label}>
                        <div className="mb-2.5 flex items-center gap-2 px-3">
                            <p className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.22em] text-zinc-600">
                                {section.label}
                            </p>
                            <span className="h-px flex-1 bg-gradient-to-r from-zinc-800 to-transparent" />
                        </div>
                        <div className="space-y-0.5">
                            {section.items.map((item) => {
                                const isActive = currentPage === item.page;

                                return (
                                    <button
                                        key={item.label}
                                        onClick={() => onNavigate(item.page)}
                                         className={`group relative flex h-10 w-full items-center gap-3 overflow-hidden rounded-lg px-3 text-left font-ui text-sm transition-all duration-200 ${
                                            isActive
                                                ? "bg-gradient-to-r from-teal-500/10 via-zinc-900 to-zinc-900 text-zinc-50"
                                                : "text-zinc-500 hover:bg-zinc-900/60 hover:text-zinc-200"
                                        }`}>
                      <span
                          className={`absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-teal-400 transition-all duration-200 ${
                              isActive
                                  ? "opacity-100 shadow-[0_0_8px_rgba(45,212,191,0.7)]"
                                  : "opacity-0"
                          }`}
                      />
                                        <item.icon
                                            className={`h-4 w-4 shrink-0 transition-colors duration-200 ${
                                                isActive
                                                    ? "text-teal-300"
                                                    : "text-zinc-600 group-hover:text-zinc-400"
                                            }`}
                                        />
                                        <span className="tracking-tight">{item.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </Scroll>
            <Divider />
            <div className="p-5">
                <div className="space-y-2">
                    <button
                        onClick={() => onNavigate("settings")}
                         className="flex h-11 w-full items-center gap-3 rounded-full border border-zinc-800 bg-zinc-900/50 px-4 font-ui text-sm text-zinc-400 hover:border-zinc-700 hover:bg-zinc-800/50 hover:text-zinc-100 transition-all"
                    >
                        <Settings className="h-4 w-4" />
                        Settings
                    </button>
                    <button
                        onClick={onLogout}
                         className="flex h-11 w-full items-center gap-3 rounded-full border border-red-900/40 bg-red-950/20 px-4 font-ui text-sm text-red-400 hover:border-red-700/60 hover:bg-red-900/30 transition-all"
                    >
                        <span className="h-4 w-4 rounded-full bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.8)]" />
                        Logout
                    </button>
                </div>
            </div>
        </aside>
    );
}