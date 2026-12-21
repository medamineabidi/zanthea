    import { useEffect, useLayoutEffect, useRef, useState } from "react";
    import { getAssetDetails, candlesToChartPoints, clearWatchlistChartCache } from "@/lib/assetService";
    import { getInitialRange } from "@/types";
    import type { ChartPoint } from "@/types";
    
    interface SparklineProps {
      ticker: string;
      assetType?: string;
      assetId?: number;
    }
    
    // One 1D history request per asset for the whole session. The watchlist can
    // re-render many times (hover, reorder, entrance animations) but we only hit
    // the market endpoint once per ticker, and only when market data is refreshed
    // (the cache is cleared by the caller on refresh).
    const historyCache = new Map<string, ChartPoint[]>();
    
    export function clearHistoryCache() {
       historyCache.clear();
       clearWatchlistChartCache();
     }
    
    // Stable per-asset accent colors. Known cryptos keep their brand color;
    // everything else derives a deterministic hue from the ticker so colors
    // never shift between renders.
    const ACCENTS: Record<string, string> = {
      "BTC": "#f59e0b", // amber
      "ETH": "#8b5cf6", // violet
      "AVAX": "#22d3ee", // cyan
      "USDC": "#3b82f6", // blue
      "TRX": "#ec4899", // pink
      "ADA": "#6366f1", // indigo
      "BNB": "#f97316", // orange
      "DOT": "#a855f7", // purple
    };
    
    function accentFor(ticker: string): string {
      if (ACCENTS[ticker]) return ACCENTS[ticker];
      let hash = 0;
      for (let i = 0; i < ticker.length; i++) {
        hash = (hash * 31 + ticker.charCodeAt(i)) % 360;
      }
      return `hsl(${hash}, 70%, 62%)`;
    }
    
    export function Sparkline({ ticker, assetType, assetId }: SparklineProps) {
        const range = getInitialRange(assetType);
        const cacheKey = `${ticker}:${range}`;
        const [points, setPoints] = useState<ChartPoint[] | null>(() => {
          console.log("[HISTORY CACHE KEY] ticker=", ticker, "range=", range, "key=", cacheKey);
          const cached = historyCache.get(cacheKey);
          if (cached) {
            console.log("[HISTORY CACHE HIT] ticker=", ticker, "key=", cacheKey, "points=", cached.length);
          } else {
            console.log("[HISTORY CACHE MISS] ticker=", ticker, "key=", cacheKey);
          }
          console.log("[HISTORY CACHE GET] ticker=", ticker, "range=", range, "key=", cacheKey, cached ? ("hit=true points=" + cached.length) : "hit=false");
          return cached ?? null;
        });
        const [drawn, setDrawn] = useState(false);
        const [pathLen, setPathLen] = useState(0);
        const pathRef = useRef<SVGPathElement | null>(null);
     
        console.log("Sparkline input", ticker, points?.length ?? 0);
    
        useEffect(() => {
          const resolvedRange = getInitialRange(assetType);
          const resolvedKey = `${ticker}:${resolvedRange}`;
          console.log("[HISTORY CACHE KEY] ticker=", ticker, "range=", resolvedRange, "key=", resolvedKey);
    
          if (historyCache.has(resolvedKey)) {
            const cached = historyCache.get(resolvedKey)!;
            console.log("[HISTORY CACHE GET] ticker=", ticker, "range=", resolvedRange, "key=", resolvedKey, "hit=true", "points=", cached.length);
            setPoints(cached);
            return;
          }
          console.log("[HISTORY CACHE GET] ticker=", ticker, "range=", resolvedRange, "key=", resolvedKey, "hit=false");
         let cancelled = false;
          console.log("[SPARKLINE] history fetch start ticker=", ticker, "range=", resolvedRange, "key=", resolvedKey);
          getAssetDetails(ticker, assetId ?? 0, resolvedRange)
            .then((details) => {
              if (cancelled) return;
              const data = details ? candlesToChartPoints(details.candles) : [];
              console.log("[SPARKLINE] history fetch done ticker=", ticker, "points=" + data.length);
              console.log("[HISTORY CACHE SET] ticker=", ticker, "range=", resolvedRange, "key=", resolvedKey, "points=" + data.length, "first_date=" + data[0]?.date, "last_date=" + data[data.length - 1]?.date);
              historyCache.set(resolvedKey, data);
              setPoints(data);
            })
            .catch(() => {});
          console.log("[SPARKLINE] history fetch scheduled ticker=", ticker);
         return () => {
           cancelled = true;
         };
       }, [ticker, assetType]);
    
      useLayoutEffect(() => {
        if (!points || points.length < 2) return undefined;
        const len = pathRef.current?.getTotalLength() ?? 0;
        if (len > 0) {
          setPathLen(len);
          const raf = requestAnimationFrame(() => setDrawn(true));
          return () => cancelAnimationFrame(raf);
        }
        return undefined;
      }, [points]);
    
      if (!points || points.length < 2) {
        console.log("[SPARKLINE EMPTY] ticker=", ticker, "points=", points?.length);
        return <div className="h-full w-full" aria-hidden />;
      }
    
      console.log("[SPARKLINE BUILD] ticker=", ticker, "points=", points.length);
      console.log("Sparkline input", ticker, points ? points.length : 0);
      console.log(
        "[SPARKLINE BUILD] first 3 points=",
        points.slice(0, 3).map((p) => ({ date: p.date, value: p.value }))
      );
      console.log(
        "[SPARKLINE BUILD] last 3 points=",
        points.slice(-3).map((p) => ({ date: p.date, value: p.value }))
      );
    
      const parsedPoints = points.map((p) => ({ ...p, parsed: Date.parse(p.date) }));
      const nanParsed = parsedPoints.filter((p) => Number.isNaN(p.parsed));
      if (nanParsed.length > 0) {
        console.warn("[SPARKLINE BUILD] NaN parsed timestamps for ticker=", ticker, nanParsed);
      }
    
      const uniqueParsed = new Set(parsedPoints.map((p) => p.parsed).filter((t) => !Number.isNaN(t)));
      console.log(
        "[SPARKLINE BUILD] unique_parsed_timestamps=",
        uniqueParsed.size,
        "total_points=",
        points.length
      );
    
      const accent = accentFor(ticker);
      const gradientId = `spark-fill-${ticker.replace(/[^a-zA-Z0-9]/g, "")}`;
    
      if (!points || points.length < 2) {
        return <div className="h-full w-full" aria-hidden />;
      }
    
      // Map the REAL returned history onto the viewBox. We keep every point and
      // only smooth visually (rounded joins/caps + a fluid spline); we do not
      // simplify or invent points.
      const W = 100;
      const H = 100;
      const values = points.map((p) => p.value);
      const min = Math.min(...values);
      const max = Math.max(...values);
      const span = max - min || 1;
      const stepX = W / (points.length - 1);
    
      const coords = points.map((p, i) => {
        const x = i * stepX;
        const y = H - ((p.value - min) / span) * (H - 6) - 3;
        return [x, y] as const;
      });
    
      // Catmull-Rom -> cubic Bézier for a smooth, fluid spline through the
      // actual data points (no fake interpolation, no aggressive simplification).
      const line = coords
        .map(([x, y], i) => {
          if (i === 0) return `M ${x.toFixed(2)} ${y.toFixed(2)}`;
          const [px, py] = coords[i - 1];
          const [nx, _ny] = coords[i + 1] ?? [x, y];
          const cp1x = px + (x - px) / 2;
          const cp2x = x - (nx - x) / 2;
          return `C ${cp1x.toFixed(2)} ${py.toFixed(2)} ${cp2x.toFixed(2)} ${y.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
        })
        .join(" ");
    
      const area = `${line} L ${W} ${H} L 0 ${H} Z`;
    
      console.log("[SPARKLINE-SVG] first coord=", coords[0], "last coord=", coords[coords.length - 1], "points=", coords.length);
      console.log("[SPARKLINE-SVG] path d first 100 chars=", line.substring(0, 100));
      console.log("Sparkline output", ticker, points ? points.length : 0);
    
      return (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full"
          aria-hidden
          style={{ display: "block" }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={accent} stopOpacity={0.25} />
              <stop offset="100%" stopColor={accent} stopOpacity={0} />
            </linearGradient>
          </defs>
    
          {/* Gradient fill fades in after the line has drawn. */}
          <path
            d={area}
            fill={`url(#${gradientId})`}
            stroke="none"
            style={{
              opacity: drawn ? 1 : 0,
              transition: "opacity 500ms ease-out 250ms",
            }}
          />
    
          {/* Thin line that draws from left to right. */}
          <path
            ref={pathRef}
            d={line}
            fill="none"
            stroke={accent}
            strokeWidth={2.25}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
            style={{
              strokeDasharray: pathLen ? pathLen : undefined,
              strokeDashoffset: drawn ? 0 : pathLen,
              transition: "stroke-dashoffset 700ms ease-out",
            }}
          />
        </svg>
      );
    }
