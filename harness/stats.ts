import type { SpreadStats } from "./types.ts";

export function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const frac = idx - lo;
  return sorted[lo] * (1 - frac) + sorted[hi] * frac;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeSpread(values: number[]): SpreadStats {
  if (values.length === 0) {
    return { min: 0, q1: 0, median: 0, q3: 0, iqr: 0, max: 0, mean: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentile(sorted, 0.25);
  const median = percentile(sorted, 0.5);
  const q3 = percentile(sorted, 0.75);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    min: round2(sorted[0]),
    q1: round2(q1),
    median: round2(median),
    q3: round2(q3),
    iqr: round2(q3 - q1),
    max: round2(sorted[sorted.length - 1]),
    mean: round2(sum / sorted.length),
  };
}

