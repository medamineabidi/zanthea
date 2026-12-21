import { describe, it, expect } from "vitest";

/**
 * Audit script for Watchlist asset color generation (post-fix).
 *
 * This replicates the CURRENT algorithm from watchlistService.ts to inspect
 * its diversity properties.
 */

// --- Current algorithm after fix (palette-based, deterministic) ---
// Replicates: getAccentColor → pickColor from allocationColorService
import {
  ALLOCATION_PALETTE,
  BG_RGB,
  contrastRatioL,
  hexToHue,
  hueDistance,
  luminanceRgb,
  pickColor,
} from "@/lib/allocationColorService";

// --- Perceptual color utilities ---
function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

interface RgbColor {
  hex: string;
  rgb: [number, number, number];
  hue: number;
}

// Parse either hex (#rrggbb) or hsl() format
function parseColor(color: string): RgbColor {
  let r: number, g: number, b: number;
  let hue: number;
  if (color.startsWith("hsl(")) {
    const match = color.match(/hsl\((\d+),\s*(\d+)%,\s*(\d+)%\)/);
    if (!match) throw new Error(`Invalid HSL: ${color}`);
    hue = parseInt(match[1], 10);
    [r, g, b] = hslToRgb(hue, parseInt(match[2], 10), parseInt(match[3], 10));
  } else {
    [r, g, b] = hexToRgb(color);
    hue = rgbToHue(r, g, b);
  }
  const hex =
    "#" +
    [r, g, b]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("");
  return { hex, rgb: [r, g, b], hue };
}

// HSL to RGB (standard algorithm)
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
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
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function rgbToHue(r: number, g: number, b: number): number {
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

function contrastRatio(fg: [number, number, number], bg: [number, number, number]): number {
  return contrastRatioL(luminanceRgb(fg), luminanceRgb(bg));
}

// Generate the audit set
const REPRESENTATIVE_TICKERS = [
  "AAPL", "GLD", "NVDA", "BTC", "ETH", "VTI", "BND", "VXUS",
  "MSFT", "GOOGL", "AMZN", "TSLA", "META", "BRK.B", "JPM",
  "XOM", "KO", "PEP", "JNJ", "PG", "DIS", "NFLX", "INTC", "AMD", "ORCL",
];

describe("Watchlist color generation audit (post-fix)", () => {
  it("reports generated colors for representative tickers", () => {
    // Simulate the deterministic assignment: pickColor maximizes hue distance
    // from already-assigned colors, producing deterministic, well-separated hues.
    const colors: { ticker: string; hex: string; rgb: RgbColor }[] = [];
    const assignedColors: string[] = [];

    for (const ticker of REPRESENTATIVE_TICKERS) {
       const color = pickColor(assignedColors.map(hexToHue));
      const parsed = parseColor(color);
      assignedColors.push(color);
      colors.push({ ticker, hex: color, rgb: parsed });
    }

    // Print audit data to console
    console.log("\n=== WATCHLIST COLOR AUDIT (POST-FIX) ===");
    console.log("Ticker | Hex       | Hue  | RGB                 | Contrast vs bg");
    console.log("-------|-----------|------|---------------------|---------------");
    for (const c of colors) {
      const contrast = contrastRatio(c.rgb.rgb, BG_RGB);
      console.log(
        `${c.ticker.padEnd(7)} | ${c.rgb.hex.padEnd(9)} | ${c.rgb.hue.toString().padStart(3)}° | rgb(${c.rgb.rgb.join(", ").padEnd(15)}) | ${contrast.toFixed(2)}:1`
      );
    }

    // Check for exact duplicate hues
    const hues = colors.map((c) => c.rgb.hue);
    const uniqueHues = new Set(hues.map(h => Math.round(h)));
    console.log(`\nUnique hues: ${uniqueHues.size}/${hues.length}`);
    console.log(`Exact duplicate hues: ${hues.length - uniqueHues.size}`);

    // Check hue clustering
    const sortedHues = [...hues].sort((a, b) => a - b);
    const minGap = Math.min(
      ...sortedHues.slice(1).map((h, i) => hueDistance(h, sortedHues[i]!),
    ));
    console.log(`Minimum hue gap: ${minGap}°`);

    // Check near-duplicates (within 8 degrees — well below the 14.4° average for 25 colors)
    let nearDuplicates = 0;
    for (let i = 0; i < colors.length; i++) {
      for (let j = i + 1; j < colors.length; j++) {
         if (hueDistance(colors[i]!.rgb.hue, colors[j]!.rgb.hue) < 8) {
          nearDuplicates++;
          console.log(
            `  Near-duplicate: ${colors[i]!.ticker} (${colors[i]!.rgb.hue.toFixed(0)}°) and ${colors[j]!.ticker} (${colors[j]!.rgb.hue.toFixed(0)}°) - gap: ${hueDistance(colors[i]!.rgb.hue, colors[j]!.rgb.hue).toFixed(1)}°`
          );
        }
      }
    }
    console.log(`Near-duplicate hue pairs (within 8°): ${nearDuplicates}`);

    // Check contrast ratios
    const lowContrast = colors.filter((c) => {
      const ratio = contrastRatio(c.rgb.rgb, BG_RGB);
      return ratio < 4.5;
    });
    console.log(`Colors with low contrast (<4.5:1): ${lowContrast.length}`);

    // Print hue distribution by sector
    const hueSectors = {
      red: 0, orange: 0, yellow: 0, green: 0,
      cyan: 0, blue: 0, purple: 0, magenta: 0,
    };
    for (const c of colors) {
      const h = c.rgb.hue;
      if (h < 20) hueSectors.red++;
      else if (h < 50) hueSectors.orange++;
      else if (h < 80) hueSectors.yellow++;
      else if (h < 150) hueSectors.green++;
      else if (h < 200) hueSectors.cyan++;
      else if (h < 280) hueSectors.blue++;
      else if (h < 330) hueSectors.purple++;
      else hueSectors.magenta++;
    }
    console.log("\nHue sector distribution:");
    for (const [sector, count] of Object.entries(hueSectors)) {
      if (count > 0) console.log(`  ${sector}: ${count}`);
    }

    console.log("\n=== END AUDIT ===");

    // Assertions: the fix should eliminate exact duplicates and ensure contrast
    expect(uniqueHues.size).toBe(hues.length);
    // With 25 colors on a 360° wheel, average separation is 14.4°.
    // Near-duplicates within 10° indicate a real clustering problem.
    expect(nearDuplicates).toBe(0);
    expect(lowContrast.length).toBe(0);
  });

  it("deterministic: same ticker set produces same colors in same order", () => {
    // Simulate two runs with the same ticker insertion order
    const colors1: string[] = [];
    const colors2: string[] = [];
    const assigned1: string[] = [];
    const assigned2: string[] = [];

    for (let i = 0; i < REPRESENTATIVE_TICKERS.length; i++) {
      const c1 = pickColor(assigned1.map(hexToHue));
      colors1.push(c1);
      assigned1.push(c1);

      const c2 = pickColor(assigned2.map(hexToHue));
      colors2.push(c2);
      assigned2.push(c2);
    }

    // Both runs should produce identical colors (deterministic)
    expect(colors1).toEqual(colors2);
  });

  it("palette colors all have good contrast against dark background", () => {
    for (const hex of ALLOCATION_PALETTE) {
      const rgb = hexToRgb(hex);
      const contrast = contrastRatio(rgb, BG_RGB);
      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }
  });
});
