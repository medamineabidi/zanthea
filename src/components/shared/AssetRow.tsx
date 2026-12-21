import { Bookmark } from "lucide-react";
import { AssetLogo } from "@/components/AssetLogo";
import { ZantheaTooltip } from "./ZantheaTooltip";
import {
  formatAssetIdentity,
  getAssetIdentityKey,
  getAssetTypeIndicatorColor,
  getAssetTypeHoverClasses,
  getAssetTypeSelectedClasses,
  TYPE_COLORS,
} from "@/lib/utils";
import type { AssetRef, SearchableAsset, WatchlistItem } from "@/types";

interface AssetRowProps {
  asset: SearchableAsset;
  isActive: boolean;
  index: number;
  isLoading?: boolean;
  isDisabled?: boolean;
  onClick?: (asset: SearchableAsset) => void;
  onAddToWatchlist?: (asset: SearchableAsset) => void;
  onToggleWatchlist?: (asset: SearchableAsset) => Promise<void>;
  watchlistItems?: WatchlistItem[];
}

export function AssetRow({
  asset,
  isActive,
  index,
  isLoading,
  isDisabled,
  onClick,
  onAddToWatchlist,
  onToggleWatchlist,
  watchlistItems,
}: AssetRowProps) {
  const identity = formatAssetIdentity({
    ticker: asset.ticker,
    name: asset.name,
    asset_type: asset.type,
    type: asset.type,
    exchange: asset.exchange,
  });

  const searchIdentityKey = getAssetIdentityKey(asset);
  const isWatched =
    watchlistItems?.some((item) => getAssetIdentityKey(item) === searchIdentityKey) ?? false;

  return (
    <div
      style={{
        animation: `searchResultIn 250ms cubic-bezier(0.22,1,0.36,1) both`,
        animationDelay: `${index * 30}ms`,
      }}
      className="relative"
    >
      <button
        onClick={() => onClick?.(asset)}
        disabled={isDisabled}
        className={`flex w-full items-center gap-4 px-5 py-3.5 text-left transition-all duration-150 border-l-2 ${
          isActive
            ? `${getAssetTypeIndicatorColor(asset.type)} ${getAssetTypeSelectedClasses(asset.type)}`
            : "border-l-transparent"
        } ${getAssetTypeHoverClasses(asset.type)} ${isLoading ? "opacity-70" : ""}`}
      >
        <div className="shrink-0">
          <AssetLogo
            asset={{
              ticker: asset.ticker,
              name: asset.name,
              asset_type: asset.type,
              logo_url: asset.logo_url,
            } as AssetRef}
            size={32}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <div className="truncate text-sm font-medium text-zinc-100">
              {identity.primary}
            </div>
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-mono ${
                TYPE_COLORS[asset.type] || TYPE_COLORS.Other
              }`}
            >
              {identity.assetType}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-zinc-500">
            <span className="truncate">{identity.secondary}</span>
            {identity.exchange && (
              <>
                <span className="text-zinc-500 shrink-0">·</span>
                <span className="truncate">{identity.exchange}</span>
              </>
            )}
          </div>
        </div>
      </button>

      {(onAddToWatchlist || onToggleWatchlist) && (
        <ZantheaTooltip content={isWatched ? "Remove from Watchlist" : "Add to Watchlist"}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              const handler = onToggleWatchlist || onAddToWatchlist;
              if (handler) handler(asset);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/80 text-zinc-500 transition-colors duration-150 hover:text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900"
          >
            <Bookmark
              className={`h-4 w-4 transition-colors duration-150 ${
                isWatched ? "fill-[#8CA597] text-[#8CA597] hover:text-[#9BB3A5]" : "text-zinc-500"
              }`}
            />
          </button>
        </ZantheaTooltip>
      )}
    </div>
  );
}
