const CONNECTIVITY_CHECK_ENDPOINTS = [
    "https://1.1.1.1/cdn-cgi/trace",
    "https://8.8.8.8/generate_204",
    "https://www.google.com/generate_204",
];
const CONNECTIVITY_TIMEOUT_MS = 3000;

const isOnlineSignalRef = { current: true };

export function setConnectivityOnline(online: boolean) {
    isOnlineSignalRef.current = online;
}

export function getLastConnectivitySignal(): boolean {
    return isOnlineSignalRef.current;
}

async function tryEndpoint(url: string, signal: AbortSignal): Promise<boolean> {
    try {
        await fetch(url, {
            method: "GET",
            mode: "no-cors",
            cache: "no-cache",
            signal,
        });
        return true;
    } catch {
        return false;
    }
}

/**
 * Performs a privacy-preserving internet connectivity check.
 *
 * This tries a small set of well-known external endpoints using `no-cors`
 * (opaque) requests. A no-cors request only succeeds if the browser's network
 * stack can reach the external host — a local backend on port 3000 alone
 * cannot satisfy it, and the response body is opaque (no readable status code).
 *
 * The check returns `true` as soon as any endpoint is reachable. Only if all
 * endpoints fail — or time out — is the connection considered unavailable.
 * This avoids false "offline" reports when a single provider is down.
 *
 * No analytics, telemetry, or data collection is performed. The endpoints used
 * (Cloudflare 1.1.1.1, Google 8.8.8.8, Google search) are public,
 * non-authenticating diagnostic endpoints that do not set cookies or require
 * user data. The `no-cors` mode and opaque response ensure the application
 * cannot read any response body or headers.
 */
export async function checkInternetConnectivity(): Promise<boolean> {
    return new Promise((resolve) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), CONNECTIVITY_TIMEOUT_MS);

        Promise.all(
            CONNECTIVITY_CHECK_ENDPOINTS.map((url) => tryEndpoint(url, controller.signal)),
        )
            .then((results) => {
                clearTimeout(timer);
                const online = results.some((r) => r);
                isOnlineSignalRef.current = online;
                resolve(online);
            })
            .catch(() => {
                clearTimeout(timer);
                isOnlineSignalRef.current = false;
                resolve(false);
            });
    });
}
