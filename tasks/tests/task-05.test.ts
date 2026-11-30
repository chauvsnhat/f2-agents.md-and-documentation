import { describe, expect, it } from "vitest";
import { summarizeDailyRevenue } from "../src/lib/analytics.ts";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-05: summarizeDailyRevenue", () => {
  it("groups non-cancelled orders by UTC date sorted ascending without mutation", () => {
    const base = createStore().orders;
    const orders = [
      { ...base[1], id: "o-late-utc", totalCents: 2000, createdAt: "2026-11-29T23:30:00.000Z" },
      { ...base[0], id: "o-early-utc", totalCents: 1500, createdAt: "2026-11-28T00:15:00.000Z" },
      {
        ...base[0],
        id: "o-cancelled",
        status: "cancelled" as const,
        totalCents: 9999,
        createdAt: "2026-11-28T12:00:00.000Z",
      },
      { ...base[1], id: "o-offset", totalCents: 1200, createdAt: "2026-11-28T22:00:00-05:00" }, // 2026-11-29T03:00:00Z
    ];
    const snapshot = orders.map((o) => o.id);

    const result = summarizeDailyRevenue(orders);
    expect(orders.map((o) => o.id)).toEqual(snapshot);
    expect(result).toEqual([
      { date: "2026-11-28", orderCount: 1, revenueCents: 1500 },
      { date: "2026-11-29", orderCount: 2, revenueCents: 3200 },
    ]);
  });
});

