import { api } from "@/api/client";

export interface WatchlistResponse {
  id: number;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface WatchlistItemResponse {
  id: number;
  asset_id: number;
  symbol: string;
  name: string;
  asset_type: string;
  provider: string;
  provider_id: string;
  added_at: string;
  exchange: string | null;
  currency: string | null;
  logo_url: string | null;
}

export async function listWatchlists(): Promise<WatchlistResponse[]> {
  const data = await api.get<WatchlistResponse[]>("/api/v1/watchlists");
  return data;
}

export async function getWatchlistItems(
  watchlistId: number = 1,
): Promise<WatchlistItemResponse[]> {
  const data = await api.get<WatchlistItemResponse[]>(
    `/api/v1/watchlists/${watchlistId}/items`,
  );
  return data;
}

export async function addWatchlistAsset(
  watchlistId: number,
  assetId: number,
): Promise<void> {
  await api.post(`/api/v1/watchlists/${watchlistId}/items/${assetId}`, {});
}

export async function removeWatchlistAsset(
  watchlistId: number,
  assetId: number,
): Promise<void> {
  await api.delete(`/api/v1/watchlists/${watchlistId}/items/${assetId}`);
}
