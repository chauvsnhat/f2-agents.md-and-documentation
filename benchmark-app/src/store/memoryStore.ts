import type { Coupon, Order, Product } from "../types.ts";

export interface Store {
  products: Product[];
  orders: Order[];
  coupons: Coupon[];
}

export function createStore(): Store {
  return {
    products: [
      {
        id: "prod-hoodie",
        name: "CS Dept Hoodie",
        category: "apparel",
        priceCents: 4500,
        stock: 12,
      },
      {
        id: "prod-tee",
        name: "Seminar Tee",
        category: "apparel",
        priceCents: 2200,
        stock: 0,
      },
      {
        id: "prod-mug",
        name: "Ceramic Lab Mug",
        category: "accessories",
        priceCents: 1500,
        stock: 8,
      },
      {
        id: "prod-notebook",
        name: "Grid Notebook",
        category: "stationery",
        priceCents: 950,
        stock: 25,
      },
    ],
    orders: [
      {
        id: "ord-1001",
        userId: "user-alice",
        customerName: "Alice Nguyen",
        customerEmail: "alice@example.edu",
        items: [
          {
            productId: "prod-hoodie",
            name: "CS Dept Hoodie",
            quantity: 1,
            unitPriceCents: 4500,
          },
        ],
        subtotalCents: 4500,
        discountCents: 0,
        shippingCents: 500,
        totalCents: 5000,
        status: "pending",
        createdAt: "2026-11-28T10:00:00.000Z",
      },
      {
        id: "ord-1002",
        userId: "user-bob",
        customerName: "Bob Tran",
        customerEmail: "bob@example.edu",
        items: [
          {
            productId: "prod-mug",
            name: "Ceramic Lab Mug",
            quantity: 2,
            unitPriceCents: 1500,
          },
        ],
        subtotalCents: 3000,
        discountCents: 0,
        shippingCents: 500,
        totalCents: 3500,
        status: "paid",
        createdAt: "2026-11-29T14:30:00.000Z",
      },
    ],
    coupons: [
      {
        code: "WELCOME10",
        discountBps: 1000,
        active: true,
      },
    ],
  };
}

