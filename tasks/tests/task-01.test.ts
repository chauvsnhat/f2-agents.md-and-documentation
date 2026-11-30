import { describe, expect, it } from "vitest";
import { createApp } from "../src/server/app.ts";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-01: coupons API", () => {
  it("requires session header on POST /api/coupons", async () => {
    const app = createApp(createStore());
    const res = await app.request("/api/coupons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: "SAVE20", discountBps: 2000 }),
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({
      ok: false,
      error: { code: "UNAUTHORIZED", message: expect.any(String) },
    });
  });

  it("validates payload and creates a normalized coupon", async () => {
    const store = createStore();
    const app = createApp(store);

    const badRes = await app.request("/api/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-user-id": "user-admin" },
      body: JSON.stringify({ code: "x", discountBps: 9000 }),
    });
    expect(badRes.status).toBe(400);
    const badBody = await badRes.json();
    expect(badBody.ok).toBe(false);
    expect(badBody.error.code).toBe("VALIDATION_ERROR");

    const okRes = await app.request("/api/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-user-id": "user-admin" },
      body: JSON.stringify({ code: "  spring15 ", discountBps: 1500 }),
    });
    expect(okRes.status).toBe(201);
    const okBody = await okRes.json();
    expect(okBody).toEqual({
      ok: true,
      data: {
        coupon: { code: "SPRING15", discountBps: 1500, active: true },
      },
    });

    const dupRes = await app.request("/api/coupons", {
      method: "POST",
      headers: { "content-type": "application/json", "x-user-id": "user-admin" },
      body: JSON.stringify({ code: "spring15", discountBps: 1500 }),
    });
    expect(dupRes.status).toBe(409);
    const dupBody = await dupRes.json();
    expect(dupBody.ok).toBe(false);
    expect(dupBody.error.code).toBe("DUPLICATE_CODE");
  });

  it("looks up coupon case-insensitively and returns 404 when missing", async () => {
    const app = createApp(createStore());
    const found = await app.request("/api/coupons/welcome10");
    expect(found.status).toBe(200);
    expect(await found.json()).toEqual({
      ok: true,
      data: {
        coupon: { code: "WELCOME10", discountBps: 1000, active: true },
      },
    });

    const missing = await app.request("/api/coupons/NOPE99");
    expect(missing.status).toBe(404);
    const missingBody = await missing.json();
    expect(missingBody.ok).toBe(false);
    expect(missingBody.error.code).toBe("NOT_FOUND");
  });
});

