import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.ts";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-02: cancel order API", () => {
  it("enforces auth, ownership, state, and restores stock", async () => {
    const store = createStore();
    const initialStock = store.products.find((p) => p.id === "prod-hoodie")!.stock;
    const app = createApp(store);

    const unauth = await app.request("/api/orders/ord-1001/cancel", { method: "POST" });
    expect(unauth.status).toBe(401);
    expect((await unauth.json()).error.code).toBe("UNAUTHORIZED");

    const forbidden = await app.request("/api/orders/ord-1001/cancel", {
      method: "POST",
      headers: { "x-user-id": "user-bob" },
    });
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe("FORBIDDEN");

    const missing = await app.request("/api/orders/ord-9999/cancel", {
      method: "POST",
      headers: { "x-user-id": "user-alice" },
    });
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("NOT_FOUND");

    const paidCancel = await app.request("/api/orders/ord-1002/cancel", {
      method: "POST",
      headers: { "x-user-id": "user-bob" },
    });
    expect(paidCancel.status).toBe(409);
    expect((await paidCancel.json()).error.code).toBe("INVALID_STATE");

    const success = await app.request("/api/orders/ord-1001/cancel", {
      method: "POST",
      headers: { "x-user-id": "user-alice" },
    });
    expect(success.status).toBe(200);
    const body = await success.json();
    expect(body.ok).toBe(true);
    expect(body.data.order.status).toBe("cancelled");
    expect(store.products.find((p) => p.id === "prod-hoodie")!.stock).toBe(initialStock + 1);
  });
});

