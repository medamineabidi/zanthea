// Persistent, identity-based allocation colors for the Allocation page.
//
// Mirrors the existing preference-persistence pattern in watchlistService
// (a localStorage keyed store that survives application restarts). Each
// asset's color is assigned exactly once, persisted, and never reassigned
// — so it stays stable across reloads, view switches, value toggles, sorting,
// market-data refreshes, and add/remove of other assets.
//
// Identity: the canonical frontend asset identity is the position symbol
// (Position.asset_id), which is what the data pipeline exposes. Colors are
// keyed by that stable identity rather than by display name, weight, or rank.
//
// Selection: a previously unseen asset receives the curated palette color
// that maximizes hue separation from every already-assigned (persisted)
// color. This is fully deterministic — no randomness, no hashing.

const ALLOCATION_COLOR_KEY = "allocation-asset-colors";

// Curated, distinctly separated palette — rich and sophisticated but far
// enough apart in hue that adjacent allocations never look alike. Selection
// (below) maximizes perceptual distance from already-assigned colors, so the
// first several assets are strongly separated and the rest cycle gracefully.
  export const ALLOCATION_PALETTE = [
  "#4f8ff7", // electric blue
  "#6c7be8", // indigo
  "#9b6fe6", // violet
  "#b070d6", // purple
  "#d85cc4", // magenta
  "#e96a92", // rose
  "#f1785c", // coral
  "#e8943c", // orange
  "#d9ae45", // amber
  "#cbd24a", // yellow
  "#9cc24a", // lime
  "#5fb15a", // green
  "#34b58a", // emerald
  "#3bb6c4", // cyan
  "#4fb0a6", // turquoise
  "#5aa6dc", // sky
];

function getStoredColors(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ALLOCATION_COLOR_KEY);
    if (raw) return JSON.parse(raw) as Record<string, string>;
  } catch {
    // ignore corrupt storage
  }
  return {};
}

function persistColors(colors: Record<string, string>) {
  try {
    localStorage.setItem(ALLOCATION_COLOR_KEY, JSON.stringify(colors));
  } catch {
    // ignore storage errors
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function rgbToHue(r: number, g: number, b: number): number {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  if (d === 0) return 0;
  let h: number;
  if (max === rn) h = ((gn - bn) / d) % 6;
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return h;
}

export function hexToHue(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHue(r, g, b);
}

export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Convert HSL to RGB hex string (for fallback color generation).
// Returns a hex string like "#rrggbb".
export function hslToHex(h: number, s: number, l: number): string {
  const hNorm = h / 360;
  const sNorm = s / 100;
  const lNorm = l / 100;
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number, g: number, b: number;
  if (sNorm === 0) {
    r = g = b = lNorm;
  } else {
    const q = lNorm < 0.5 ? lNorm * (1 + sNorm) : lNorm + sNorm - lNorm * sNorm;
    const p = 2 * lNorm - q;
    r = hue2rgb(p, q, hNorm + 1 / 3);
    g = hue2rgb(p, q, hNorm);
    b = hue2rgb(p, q, hNorm - 1 / 3);
  }
  const toHex = (c: number) => Math.round(c * 255).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// Compute relative luminance of an RGB color (0-255 per channel).
export function luminanceRgb(rgb: [number, number, number]): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

// Compute contrast ratio between two luminance values.
export function contrastRatioL(l1: number, l2: number): number {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Pick the palette color that maximizes separation from every already-
// assigned (persisted) color. Fully deterministic and order-independent
// with respect to the set of assigned hues. When all palette colors are in
// use, falls back to a hue that maximizes total angular distance from existing
// ones.
export function pickColor(assignedHues: number[]): string {
  // Phase 1: try the curated palette (first N assets get optimal separation)
  let best = ALLOCATION_PALETTE[0];
  let bestScore = -1;
  for (const candidate of ALLOCATION_PALETTE) {
    const hue = hexToHue(candidate);
    const minDist = assignedHues.length
      ? Math.min(...assignedHues.map((h) => hueDistance(hue, h)))
      : 360;
    if (minDist > bestScore) {
      bestScore = minDist;
      best = candidate;
    }
  }

  // Phase 2: if all palette hues are already used, pick a hash-dispersed hue
  // that maximizes separation from existing ones
  const paletteHues = ALLOCATION_PALETTE.map(hexToHue);
  const allPaletteUsed = paletteHues.every((ph) =>
    assignedHues.some((ah) => hueDistance(ph, ah) < 1),
  );
  if (!allPaletteUsed) return best;

  // Phase 2: all 16 palette colors are taken. Search the hue wheel for a
  // color that maximizes hue separation from existing colors while also
  // achieving ≥4.5:1 contrast against the dark background.
  const bgLum = luminanceRgb(BG_RGB);
  const MIN_CONTRAST = 4.5;

  // Scan candidate hues (5° steps) and for each, find the best (sat, light)
  // combo that gives adequate contrast. Score primarily on hue separation.
  let bestHex = hslToHex(0, 75, 60);
  let bestHueScore = -1;

  for (let h = 0; h < 360; h += 2) {
    const dists = assignedHues.map((ah) => hueDistance(h, ah));
    const minDist = Math.min(...dists);
    const sumDist = dists.reduce((a, b) => a + b, 0);

    // Find best sat/light for this hue that achieves ≥4.5:1 contrast
    let localBestHex = hslToHex(h, 75, 60);
    let localBestContrast = 0;
    for (let l = 40; l <= 90; l++) {
      for (const s of [60, 75, 90]) {
        const hex = hslToHex(h, s, l);
        const lum = luminanceRgb(hexToRgb(hex));
        const contrast = contrastRatioL(lum, bgLum);
        if (contrast > localBestContrast) {
          localBestContrast = contrast;
          localBestHex = hex;
        }
      }
    }

    // Score: minDist (primary), sumDist (secondary), contrast (tertiary)
    const contrastBonus = localBestContrast >= MIN_CONTRAST ? 1 : 0;
    const score = minDist * 100000 + sumDist * 100 + contrastBonus * 1000 + localBestContrast;
    if (score > bestHueScore) {
      bestHueScore = score;
      bestHex = localBestHex;
    }
  }

  return bestHex;
}

// Background RGB for the dark theme Watchlist (bg-zinc-900/50)
export const BG_RGB: [number, number, number] = [24, 24, 24];

/**
 * Persistent allocation color for a single asset, keyed by its canonical
 * frontend identity (the position symbol). Returns the existing color if one
 * is already persisted, otherwise selects the best-separated palette color,
 * persists it, and returns it. Existing assignments are never mutated.
 */
export function getAllocationColor(assetId: string): string {
  const colors = getStoredColors();
  if (colors[assetId]) return colors[assetId];
  const assignedHues = Object.values(colors).map(hexToHue);
  const next = pickColor(assignedHues);
  persistColors({ ...colors, [assetId]: next });
  return next;
}

/**
 * Deterministic group color derived from its constituent asset colors
 * (used by the Asset type view, where multiple holdings share a label).
 * Averaging the member base colors yields a stable, on-palette tone that
 * depends only on the persisted member colors — switching views never
 * changes the underlying asset colors.
 */
export function blendColors(hexes: string[]): string {
  if (hexes.length === 0) return ALLOCATION_PALETTE[0];
  const sum = hexes.reduce(
    (acc, hex) => {
      const [r, g, b] = hexToRgb(hex);
      acc[0] += r;
      acc[1] += g;
      acc[2] += b;
      return acc;
    },
    [0, 0, 0],
  );
  const n = hexes.length;
  const toHex = (c: number) => Math.round(c / n).toString(16).padStart(2, "0");
  return `#${toHex(sum[0])}${toHex(sum[1])}${toHex(sum[2])}`;
}
