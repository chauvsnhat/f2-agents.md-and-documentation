import { describe, expect, it } from "vitest";
import { calculateCartTotals } from "../src/lib/cart.ts";

describe("task-04: calculateCartTotals", () => {
  it("calculates integer cents totals with shipping threshold and coupon", () => {
    const items = [
      { priceCents: 1999, quantity: 2 }, // 3998
      { priceCents: 505, quantity: 1 },  // 505 -> subtotal 4503
    ];
    const snapshot = JSON.stringify(items);

    const noCoupon = calculateCartTotals(items);
    expect(noCoupon).toEqual({
      subtotalCents: 4503,
      discountCents: 0,
      shippingCents: 500,
      totalCents: 5003,
    });
    expect(JSON.stringify(items)).toBe(snapshot);

    const activeCoupon = calculateCartTotals(
      [{ priceCents: 5000, quantity: 1 }],
      { discountBps: 1000, active: true }
    );
    // 5000 - 500 = 4500 (< 5000 => shipping 500) => 5000
    expect(activeCoupon).toEqual({
      subtotalCents: 5000,
      discountCents: 500,
      shippingCents: 500,
      totalCents: 5000,
    });

    const freeShipping = calculateCartTotals(
      [{ priceCents: 6000, quantity: 1 }],
      { discountBps: 1000, active: true }
    );
    // 6000 - 600 = 5400 (>= 5000 => free shipping)
    expect(freeShipping).toEqual({
      subtotalCents: 6000,
      discountCents: 600,
      shippingCents: 0,
      totalCents: 5400,
    });

    const inactiveCoupon = calculateCartTotals(
      [{ priceCents: 5000, quantity: 1 }],
      { discountBps: 2000, active: false }
    );
    expect(inactiveCoupon).toEqual({
      subtotalCents: 5000,
      discountCents: 0,
      shippingCents: 0,
      totalCents: 5000,
    });
  });

  it("returns all zeros for empty cart", () => {
    expect(calculateCartTotals([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      shippingCents: 0,
      totalCents: 0,
    });
  });
});

