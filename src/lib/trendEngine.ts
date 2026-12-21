export interface TrendResult {
    status: "Surging" | "Rising" | "Stabilizing" | "Dipping" | "Falling";
    score: number;
    confidence: number;
    direction: number;
    momentum: number;
    consistency: number;
    slope: number;
    isAvailable: boolean;
}

function cleanPoints(points: { date: string; value: number }[]): { date: string; value: number }[] {
    const seen = new Map<string, number>();
    for (const p of points) {
        if (p.value == null || !Number.isFinite(p.value) || p.value <= 0) continue;
        const dateKey = p.date.slice(0, 10);
        seen.set(dateKey, p.value);
    }
    return Array.from(seen.entries())
        .map(([date, value]) => ({ date, value }))
        .sort((a, b) => a.date.localeCompare(b.date));
}

function calculateDirection(points: { value: number }[]): number {
    if (points.length < 2) return 0;
    const first = points[0].value;
    const last = points[points.length - 1].value;
    if (first <= 0 || last <= 0) return 0;
    const return_ = (last / first) - 1;
    return Math.max(-1, Math.min(1, return_ * 2));
}

function calculateMomentum(points: { value: number }[]): number {
    if (points.length < 4) return 0;

    const recentWindowSize = Math.min(
        7,
        Math.max(5, Math.floor(points.length * 0.25))
    );

    const recent = points.slice(-recentWindowSize);

    const recentAvg = calculateAverageLogReturn(recent);
    const overallAvg = calculateAverageLogReturn(points);

    const allReturns = calculateLogReturns(points);

    const avgAbsReturn =
        allReturns.reduce(
            (sum, value) => sum + Math.abs(value),
            0
        ) / Math.max(allReturns.length, 1);

    if (avgAbsReturn < 1e-10) return 0;

    const acceleration = recentAvg - overallAvg;

    const normalized = acceleration / avgAbsReturn;

    return Math.max(-1, Math.min(1, normalized));
}

function calculateLogReturns(points: { value: number }[]): number[] {
    const logReturns: number[] = [];
    for (let i = 1; i < points.length; i++) {
        if (points[i - 1].value > 0 && points[i].value > 0) {
            logReturns.push(Math.log(points[i].value / points[i - 1].value));
        }
    }
    return logReturns;
}

function calculateAverageLogReturn(points: { value: number }[]): number {
    if (points.length < 2) return 0;

    const logReturns: number[] = [];
    for (let i = 1; i < points.length; i++) {
        if (points[i - 1].value > 0 && points[i].value > 0) {
            logReturns.push(Math.log(points[i].value / points[i - 1].value));
        }
    }

    if (logReturns.length === 0) return 0;
    const sum = logReturns.reduce((acc, r) => acc + r, 0);
    return sum / logReturns.length;
}

function calculateConsistency(points: { value: number }[]): number {
    if (points.length < 3) return 0;

    const dailyReturns: number[] = [];
    for (let i = 1; i < points.length; i++) {
        if (points[i - 1].value > 0 && points[i].value > 0) {
            dailyReturns.push((points[i].value / points[i - 1].value) - 1);
        }
    }

    if (dailyReturns.length < 2) return 0;

    const posLog = dailyReturns.filter(r => r > 0).length;
    const negLog = dailyReturns.filter(r => r < 0).length;
    const totalLog = dailyReturns.length;

    return (posLog - negLog) / totalLog;
}

function calculateSlope(points: { value: number }[]): number {
    if (points.length < 3) return 0;

    const logPrices = points.map(p => Math.log(p.value));
    const n = logPrices.length;
    const xMean = (n - 1) / 2;
    const yMean = logPrices.reduce((a, b) => a + b, 0) / n;

    let numerator = 0;
    let denominator = 0;
    for (let i = 0; i < n; i++) {
        const dx = i - xMean;
        numerator += dx * (logPrices[i] - yMean);
        denominator += dx * dx;
    }

    const slope = denominator !== 0 ? numerator / denominator : 0;
    return Math.max(-1, Math.min(1, slope / 0.02));
}

function calculateConfidence(
    points: { value: number }[],
    compositeScore: number,
    consistency: number,
): number {
    const obsScore = Math.min(1, points.length / 20);
    const consistencyScore = Math.abs(consistency);

    const dailyReturns: number[] = [];
    for (let i = 1; i < points.length; i++) {
        if (points[i - 1].value > 0 && points[i].value > 0) {
            dailyReturns.push((points[i].value / points[i - 1].value) - 1);
        }
    }

    const meanAbsReturn = dailyReturns.length > 0
        ? dailyReturns.reduce((s, r) => s + Math.abs(r), 0) / dailyReturns.length
        : 0;
    const meanReturn = dailyReturns.length > 0
        ? dailyReturns.reduce((s, r) => s + r, 0) / dailyReturns.length
        : 0;
    const variance = dailyReturns.length > 0
        ? dailyReturns.reduce((s, r) => s + (r - meanReturn) ** 2, 0) / dailyReturns.length
        : 0;
    const stdDev = Math.sqrt(variance);

    let volatilityScore: number;
    if (meanAbsReturn <= 0) {
        volatilityScore = stdDev > 0 ? 0 : 1;
    } else {
        const cv = stdDev / meanAbsReturn;
        volatilityScore = Math.max(0, Math.min(1, 1 - cv / 2));
    }

    const trendStrength = Math.abs(compositeScore);

    const rawConfidence =
        obsScore * 0.15 +
        consistencyScore * 0.25 +
        volatilityScore * 0.20 +
        trendStrength * 0.40;

    return Math.max(0, Math.min(100, rawConfidence * 100));
}

function classifyTrend(score: number): "Surging" | "Rising" | "Stabilizing" | "Dipping" | "Falling" {
    if (score >= 0.60) return "Surging";
    if (score >= 0.20) return "Rising";
    if (score > -0.20) return "Stabilizing";
    if (score > -0.60) return "Dipping";
    return "Falling";
}

export function calculateTrend(points: { date: string; value: number }[]): TrendResult {
    const cleaned = cleanPoints(points);

    if (cleaned.length < 2) {
        return {
            status: "Stabilizing",
            score: 0,
            confidence: 0,
            direction: 0,
            momentum: 0,
            consistency: 0,
            slope: 0,
            isAvailable: false,
        };
    }

    const direction = calculateDirection(cleaned);
    const momentum = calculateMomentum(cleaned);
    const consistency = calculateConsistency(cleaned);
    const slope = calculateSlope(cleaned);

    const score =
        direction * 0.40 +
        momentum * 0.25 +
        consistency * 0.20 +
        slope * 0.15;

    const clampedScore = Math.max(-1, Math.min(1, score));
    const confidence = calculateConfidence(cleaned, clampedScore, consistency);
    const status = classifyTrend(clampedScore);

    return {
        status,
        score: clampedScore,
        confidence,
        direction,
        momentum,
        consistency,
        slope,
        isAvailable: true,
    };
}
