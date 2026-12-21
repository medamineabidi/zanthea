import { api } from "@/api/client";

export interface ActivityEvent {
    id: number;
    event_type: string;
    entity_type: string;
    entity_id: string | null;
    metadata: Record<string, unknown> | null;
    created_at: string;
}

export interface RecentActivityResponse {
    events: ActivityEvent[];
}

export async function getRecentActivity(limit = 20): Promise<ActivityEvent[]> {
    const data = await api.get<ActivityEvent[]>(`/api/v1/activity/recent?limit=${limit}`);
    return data;
}

export async function recordActivity(
    eventType: string,
    entityType: string,
    entityId?: string | null,
    metadata?: Record<string, unknown>,
): Promise<void> {
    await api.post("/api/v1/activity/record", {
        event_type: eventType,
        entity_type: entityType,
        entity_id: entityId ?? null,
        metadata: metadata ?? {},
    });
}
