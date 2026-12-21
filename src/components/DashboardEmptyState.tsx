import { useState } from "react";
import { HelpCircle, Lock, RadioTower, Ban } from "lucide-react";
import { PageShell } from "@/components/shared/PageShell";
import { AssetLogo } from "@/components/AssetLogo";
import { Divider } from "@/components/shared/Divider";

type SuggestedAssetType = "Crypto" | "Stock" | "ETF" | "Commodity";

function getGreeting(hour: number): string {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
}

export interface SuggestedAsset {
    ticker: string;
    name: string;
    type: SuggestedAssetType;
    logo_url?: string | null;
}

interface NavTip {
    label: string;
    description: string;
}

interface DashboardEmptyStateProps {
    userName: string;
    onAddPosition: () => void;
    onSearchTicker: () => void;
    onImportCsv: () => void;
    onAddSuggested: (asset: SuggestedAsset) => void;
    onInfoModalOpen?: () => void;
}

const GOLD = "#D4AF37";
const SAGE = "#8ca597";
const SAGE_BORDER = "rgba(140, 165, 151, 0.35)";
const SAGE_TAB_BG = "rgba(140, 165, 151, 0.12)";

const SUGGESTED_ASSETS: SuggestedAsset[] = [
    { ticker: "AAPL", name: "Apple Inc.", type: "Stock" },
    { ticker: "MSFT", name: "Microsoft Corp.", type: "Stock" },
    { ticker: "QQQ", name: "Invesco QQQ Trust", type: "ETF" },
    { ticker: "BTC", name: "Bitcoin", type: "Crypto" },
    { ticker: "GLD", name: "SPDR Gold Shares", type: "ETF" },
];

const NAV_TIPS: NavTip[] = [
    { label: "Allocation", description: "see how your portfolio is divided across stocks, ETFs, crypto, and other asset types." },
    { label: "Performance", description: "follow how your portfolio value and returns change over time." },
    { label: "Watchlist", description: "keep an eye on assets you are interested in without adding them to your portfolio." },
    { label: "Graph comparison", description: "compare the price performance of assets, indexes, and other tickers side by side." },
    { label: "Transactions", description: "review every buy, sell, and imported transaction that makes up your portfolio history." },
];

const PRIVACY_TIPS = [
    {
        icon: Lock,
        title: "Everything stays on this device",
        description: "Your portfolio lives on your machine. No accounts, no cloud, no sync.",
    },
    {
        icon: RadioTower,
        title: "Only prices come in",
        description: "The only outside requests go to market data providers. Your holdings never leave.",
    },
    {
        icon: Ban,
        title: "No subscription, ever",
        description: "Nothing to sign up for, nothing to renew, nothing to cancel. It's just yours.",
    },
];

function formatDate(date: Date): string {
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const month = months[date.getMonth()];
    const day = date.getDate();
    const year = date.getFullYear();
    return `${month} ${day}, ${year}`;
}

export function DashboardEmptyState({
                                        userName,
                                        onAddPosition,
                                        onSearchTicker,
                                        onImportCsv,
                                        onAddSuggested,
                                        onInfoModalOpen,
                                    }: DashboardEmptyStateProps) {
    const [loadingTicker, setLoadingTicker] = useState<string | null>(null);
    const handleAddSuggested = async (asset: SuggestedAsset) => {
        setLoadingTicker(asset.ticker);
        await onAddSuggested(asset);
        setLoadingTicker(null);
    };

    return (
        <PageShell
            header={
                <div>
                    <span className="inline-block font-display text-[68px] font-normal leading-[0.68] text-[#D4AF37] mb-5"
                          style={{
                              transform: "scaleX(1.08) translateY(3px)",
                              transformOrigin: "left center",
                          }}
                    >
                        Z
                    </span>

                    <div className="mb-1 flex items-center gap-3">
                        <p className="text-[11px] uppercase tracking-[0.18em] text-zinc-500">
                            {formatDate(new Date())}
                        </p>
                        {onInfoModalOpen && (
                            <button
                                type="button"
                                onClick={onInfoModalOpen}
                                aria-label="FAQ"
                                className="inline-flex h-5.5 w-5.5 items-center justify-center rounded-md border border-zinc-700/40 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300 transition-colors"
                            >
                                <HelpCircle className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>

                    <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-zinc-50 leading-tight mb-4">
                        {getGreeting(new Date().getHours())}, {userName}
                    </h1>

                    <p className="text-[15px] text-[#8d8b85] leading-[1.6]">
                        Nothing here yet. Add your first position and the rest will fill in.
                    </p>
                </div>
            }
        >
            <div className="min-h-0 flex flex-1 flex-col">
                <div className="w-11/12 mx-auto flex min-h-0 flex-1 flex-col px-5 sm:px-7 pb-5 sm:pb-7">

                    {/* Primary actions */}
                    <div className="-mt-3 mb-6 flex items-center gap-2.5 flex-wrap">
                        <button
                            onClick={onAddPosition}
                            className="inline-flex items-center gap-1.5 h-[36px] px-4 rounded-lg text-[13px] font-bold text-[#201a06] transition-all duration-150 hover:-translate-y-px"
                            style={{ backgroundColor: GOLD }}
                        >
                            + Add a position
                        </button>
                        <button
                            onClick={onSearchTicker}
                            className="inline-flex items-center gap-1.5 h-[36px] px-4 rounded-lg text-[13px] font-semibold text-zinc-300 border border-white/[0.1] bg-white/[0.03] transition-all duration-150 hover:-translate-y-px hover:bg-white/[0.06]"
                        >
                            Search a ticker
                        </button>
                    </div>

                    <Divider></Divider>
                    <div aria-hidden="true" className="h-7 shrink-0" />

                    {/* Main Grid (no flex-1 so the tips row sits right under the columns) */}
                    <div className="grid grid-cols-1 items-stretch lg:grid-cols-[1.55fr_1fr] gap-5">

                        {/* LEFT: CSV import + getting-around tips */}
                        <div className="min-w-0 flex h-full flex-col">
                            <div className="px-2">
                                <button
                                    onClick={onImportCsv}
                                    className="group flex w-full items-start gap-3 rounded-xl border border-dashed px-4 py-4 text-left transition-colors duration-200 hover:bg-white/[0.02]"
                                    style={{ borderColor: "rgba(212,175,55,0.3)", backgroundColor: "rgba(212,175,55,0.035)" }}
                                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = "rgba(212,175,55,0.55)")}
                                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = "rgba(212,175,55,0.3)")}
                                >
                                    <span className="shrink-0 text-lg" style={{ color: GOLD }}>→</span>
                                    <div className="min-w-0 flex-1">
                                        <p className="text-[13.5px] font-semibold text-zinc-100">Have a lot to add?</p>
                                        <p className="mt-0.5 text-[12px] text-[#8d8b85]">Import a CSV and skip the manual entry.</p>
                                    </div>
                                    <span className="shrink-0 self-center text-[11.5px] font-bold" style={{ color: GOLD }}>
                                        Import →
                                    </span>
                                </button>

                                <div
                                    className="mt-4 flex flex-col rounded-2xl p-[22px] pt-[26px] transition-colors duration-200"
                                    style={{ border: `1px solid ${SAGE_BORDER}`, backgroundColor: "rgba(140,165,151,0.05)" }}
                                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = "rgba(140,165,151,0.6)")}
                                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = SAGE_BORDER)}
                                >
                                    <div className="mb-3.5 flex items-start gap-3">
                                        <span className="shrink-0 mt-0.5 text-[17px]" style={{ color: SAGE }}>✦</span>
                                        <div>
                                            <h3 className="text-[13.5px] font-semibold text-zinc-100">Getting around</h3>
                                            <p className="mt-0.5 text-xs text-[#8d8b85] leading-relaxed">
                                                A quick map of where things live once you've added something.
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-col gap-3">
                                        {NAV_TIPS.map((tip, idx) => (
                                            <div key={tip.label} className="flex items-start gap-2.5">
                                                <span
                                                    className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                                                    style={{ backgroundColor: SAGE_TAB_BG, color: SAGE }}
                                                >
                                                    {idx + 1}
                                                </span>
                                                <p className="text-[12.5px] leading-relaxed text-zinc-300">
                                                    <span className="font-semibold text-zinc-100">{tip.label}</span> — {tip.description}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* RIGHT COLUMN */}
                        <div className="min-w-0 flex flex-col gap-4">
                            <div className="rounded-xl border border-zinc-800/40 bg-zinc-900/20 px-4 py-3.5 transition-colors duration-200 hover:bg-zinc-900/30">
                                <div className="mb-2 flex items-baseline gap-2.5 pl-0.5">
                                    <span
                                        className="font-display leading-none"
                                        style={{
                                            fontSize: "15px",
                                            color: GOLD,
                                        }}
                                    >
                                        §
                                    </span>
                                    <h2 className="text-[10.5px] font-ui uppercase tracking-[0.06em] text-[#565550]">
                                        a few to start with
                                    </h2>
                                </div>

                                <div>
                                    {SUGGESTED_ASSETS.map((asset) => {
                                        const isLoading = loadingTicker === asset.ticker;
                                        return (
                                            <button
                                                key={asset.ticker}
                                                onClick={() => handleAddSuggested(asset)}
                                                disabled={isLoading}
                                                className={`flex w-full items-center gap-4 rounded-lg px-2 py-2.5 text-left transition-colors duration-150 border-b border-white/5 last:border-b-0 ${
                                                    isLoading ? "opacity-60" : "hover:bg-white/[0.04]"
                                                }`}
                                            >
                                                 <span className="shrink-0 overflow-hidden rounded-full">
                                                  <AssetLogo
                                                      asset={{
                                                          ticker: asset.ticker,
                                                          name: asset.name,
                                                          asset_type: asset.type,
                                                      }}
                                                      size={32}
                                                  />
                                                 </span>

                                                <div className="grid flex-1 grid-cols-[50px_1fr] items-center min-w-0">
                                                     <span className="text-[13.5px] font-semibold text-zinc-200">
                                                         {asset.ticker}
                                                     </span>
                                                    <span className="truncate pr-3 text-[12px] text-zinc-500">
                                                         {asset.name} · {asset.type}
                                                     </span>
                                                </div>

                                                <span
                                                    className="shrink-0 rounded-md px-2.5 py-1 text-[11.5px] font-bold"
                                                    style={{ color: SAGE, backgroundColor: SAGE_TAB_BG, border: `1px solid ${SAGE_BORDER}` }}
                                                >
                                                    + Add
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <p className="mt-3 px-0.5 text-[11px] leading-relaxed text-[#565550]">
                                    Just there in case it's easier than typing a ticker — search works fine too.
                                </p>
                            </div>
                        </div>

                        {/* Privacy tips: full width, spans both columns */}
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-2">
                            {PRIVACY_TIPS.map(({ icon: Icon, title, description }) => (
                                <div
                                    key={title}
                                    className="flex min-h-[50px] items-start gap-3 rounded-xl border border-zinc-800/40 bg-zinc-900/20 px-4 py-5 transition-colors duration-200 hover:bg-zinc-900/30"
                                >
                                    <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0" style={{ color: SAGE }} />
                                    <div>
                                        <h4 className="text-[12.5px] font-semibold text-zinc-100">{title}</h4>
                                        <p className="mt-1 text-[11.5px] leading-relaxed text-[#8d8b85]">{description}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </PageShell>
    );
}