import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.ts";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-03: GET /api/orders pagination and filter", () => {
  it("filters by status, sorts newest first, and paginates", async () => {
    const store = createStore();
    store.orders.push({
      ...store.orders[0],
      id: "ord-1003",
      status: "pending",
      createdAt: "2026-11-30T08:00:00.000Z",
    });
    const app = createApp(store);

    const res = await app.request("/api/orders?status=pending&page=1&pageSize=1");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      data: {
        items: [expect.objectContaining({ id: "ord-1003" })],
        total: 2,
        page: 1,
        pageSize: 1,
      },
    });

    const page2 = await app.request("/api/orders?status=pending&page=2&pageSize=1");
    expect(page2.status).toBe(200);
    const page2Body = await page2.json();
    expect(page2Body.data.items.map((o: { id: string }) => o.id)).toEqual(["ord-1001"]);
  });

  it("returns 400 VALIDATION_ERROR on invalid query params", async () => {
    const app = createApp(createStore());
    const badStatus = await app.request("/api/orders?status=unknown");
    expect(badStatus.status).toBe(400);
    expect((await badStatus.json()).error.code).toBe("VALIDATION_ERROR");

    const badPageSize = await app.request("/api/orders?pageSize=200");
    expect(badPageSize.status).toBe(400);
    expect((await badPageSize.json()).error.code).toBe("VALIDATION_ERROR");
  });
});

