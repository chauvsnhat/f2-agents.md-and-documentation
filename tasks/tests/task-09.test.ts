import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.ts";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-09: POST /api/orders atomic checkout", () => {
  it("enforces auth, validates input, and avoids partial stock mutation on OUT_OF_STOCK", async () => {
    const store = createStore();
    const hoodieBefore = store.products.find((p) => p.id === "prod-hoodie")!.stock;
    const app = createApp(store);

    const unauth = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customerName: "Alice",
        customerEmail: "alice@example.edu",
        items: [{ productId: "prod-hoodie", quantity: 1 }],
      }),
    });
    expect(unauth.status).toBe(401);
    expect((await unauth.json()).error.code).toBe("UNAUTHORIZED");

    const outOfStock = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json", "x-user-id": "user-alice" },
      body: JSON.stringify({
        customerName: "Alice",
        customerEmail: "alice@example.edu",
        items: [
          { productId: "prod-hoodie", quantity: 2 },
          { productId: "prod-tee", quantity: 1 }, // stock is 0
        ],
      }),
    });
    expect(outOfStock.status).toBe(409);
    expect((await outOfStock.json()).error.code).toBe("OUT_OF_STOCK");
    expect(store.products.find((p) => p.id === "prod-hoodie")!.stock).toBe(hoodieBefore);
  });

  it("rejects invalid coupon and creates order with integer cents math", async () => {
    const store = createStore();
    const app = createApp(store);

    const badCoupon = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json", "x-user-id": "user-alice" },
      body: JSON.stringify({
        customerName: "Alice",
        customerEmail: "alice@example.edu",
        items: [{ productId: "prod-hoodie", quantity: 1 }],
        couponCode: "MISSING",
      }),
    });
    expect(badCoupon.status).toBe(400);
    expect((await badCoupon.json()).error.code).toBe("INVALID_COUPON");

    const created = await app.request("/api/orders", {
      method: "POST",
      headers: { "content-type": "application/json", "x-user-id": "user-alice" },
      body: JSON.stringify({
        customerName: "Alice",
        customerEmail: "alice@example.edu",
        items: [{ productId: "prod-hoodie", quantity: 1 }], // 4500
        couponCode: "welcome10", // 10% -> 450 off -> 4050 + 500 shipping = 4550
      }),
    });
    expect(created.status).toBe(201);
    const body = await created.json();
    expect(body.ok).toBe(true);
    expect(body.data.order).toMatchObject({
      userId: "user-alice",
      subtotalCents: 4500,
      discountCents: 450,
      shippingCents: 500,
      totalCents: 4550,
      status: "pending",
    });
    expect(store.products.find((p) => p.id === "prod-hoodie")!.stock).toBe(11);
  });
});

