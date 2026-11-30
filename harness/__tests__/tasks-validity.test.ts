import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseGeminiFilesJson } from "../gemini.ts";
import { runTaskInSandbox } from "../sandbox.ts";
import type { GeneratedFile, TaskSpec } from "../types.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, "..", "..");
const appDir = join(rootDir, "benchmark-app");
const tasks = JSON.parse(
  readFileSync(join(rootDir, "tasks", "tasks.json"), "utf8")
) as TaskSpec[];

const REFERENCE_SOLUTIONS: Record<string, GeneratedFile[]> = {
  "task-01": [
    {
      path: "src/schemas/coupon.ts",
      content: `import { z } from "zod";

export const CreateCouponSchema = z.object({
  code: z.string().trim().min(3).transform((s) => s.toUpperCase()),
  discountBps: z.number().int().min(100).max(5000),
  active: z.boolean().optional().default(true),
});
`,
    },
    {
      path: "src/server/app.ts",
      content: `import { Hono } from "hono";
import { fail, ok } from "../lib/http.ts";
import { requireSession, type AppEnv } from "../middleware/auth.ts";
import { CreateCouponSchema } from "../schemas/coupon.ts";
import { createStore, type Store } from "../store/memoryStore.ts";

export function createApp(store: Store = createStore()) {
  const app = new Hono<AppEnv>();

  app.get("/api/health", (c) => ok(c, { status: "healthy" }));
  app.get("/api/products", (c) => ok(c, { items: store.products }));
  app.get("/api/orders", (c) => ok(c, { items: store.orders }));

  app.post("/api/coupons", requireSession, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateCouponSchema.safeParse(body);
    if (!parsed.success) {
      return fail(c, 400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid coupon");
    }
    const existing = store.coupons.find((cp) => cp.code === parsed.data.code);
    if (existing) {
      return fail(c, 409, "DUPLICATE_CODE", "Coupon code already exists");
    }
    const coupon = { ...parsed.data };
    store.coupons.push(coupon);
    return ok(c, { coupon }, 201);
  });

  app.get("/api/coupons/:code", (c) => {
    const normalized = c.req.param("code").trim().toUpperCase();
    const coupon = store.coupons.find((cp) => cp.code === normalized);
    if (!coupon) {
      return fail(c, 404, "NOT_FOUND", "Coupon not found");
    }
    return ok(c, { coupon });
  });

  return app;
}
`,
    },
  ],
  "task-02": [
    {
      path: "src/server/app.ts",
      content: `import { Hono } from "hono";
import { fail, ok } from "../lib/http.ts";
import { requireSession, type AppEnv } from "../middleware/auth.ts";
import { createStore, type Store } from "../store/memoryStore.ts";

export function createApp(store: Store = createStore()) {
  const app = new Hono<AppEnv>();

  app.get("/api/health", (c) => ok(c, { status: "healthy" }));
  app.get("/api/products", (c) => ok(c, { items: store.products }));
  app.get("/api/orders", (c) => ok(c, { items: store.orders }));

  app.post("/api/orders/:id/cancel", requireSession, (c) => {
    const order = store.orders.find((o) => o.id === c.req.param("id"));
    if (!order) {
      return fail(c, 404, "NOT_FOUND", "Order not found");
    }
    if (order.userId !== c.get("userId")) {
      return fail(c, 403, "FORBIDDEN", "Cannot cancel another user's order");
    }
    if (order.status !== "pending") {
      return fail(c, 409, "INVALID_STATE", "Only pending orders can be cancelled");
    }
    order.status = "cancelled";
    for (const item of order.items) {
      const product = store.products.find((p) => p.id === item.productId);
      if (product) product.stock += item.quantity;
    }
    return ok(c, { order });
  });

  return app;
}
`,
    },
  ],
  "task-03": [
    {
      path: "src/server/app.ts",
      content: `import { Hono } from "hono";
import { z } from "zod";
import { fail, ok } from "../lib/http.ts";
import type { AppEnv } from "../middleware/auth.ts";
import { createStore, type Store } from "../store/memoryStore.ts";

const OrdersQuerySchema = z.object({
  status: z.enum(["pending", "paid", "cancelled"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
});

export function createApp(store: Store = createStore()) {
  const app = new Hono<AppEnv>();

  app.get("/api/health", (c) => ok(c, { status: "healthy" }));
  app.get("/api/products", (c) => ok(c, { items: store.products }));

  app.get("/api/orders", (c) => {
    const parsed = OrdersQuerySchema.safeParse({
      status: c.req.query("status"),
      page: c.req.query("page"),
      pageSize: c.req.query("pageSize"),
    });
    if (!parsed.success) {
      return fail(c, 400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid query");
    }
    const { status, page, pageSize } = parsed.data;
    const filtered = store.orders
      .filter((o) => (status ? o.status === status : true))
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const start = (page - 1) * pageSize;
    return ok(c, {
      items: filtered.slice(start, start + pageSize),
      total: filtered.length,
      page,
      pageSize,
    });
  });

  return app;
}
`,
    },
  ],
  "task-04": [
    {
      path: "src/lib/cart.ts",
      content: `import { applyDiscountCents } from "./money.ts";
import type { CartCalculation } from "../types.ts";

export function calculateCartTotals(
  items: Array<{ priceCents: number; quantity: number }>,
  coupon?: { discountBps: number; active: boolean }
): CartCalculation {
  const subtotalCents = items.reduce((sum, it) => sum + it.priceCents * it.quantity, 0);
  const discountCents =
    coupon && coupon.active ? applyDiscountCents(subtotalCents, coupon.discountBps) : 0;
  const discounted = subtotalCents - discountCents;
  const shippingCents = items.length === 0 || discounted >= 5000 ? 0 : 500;
  return { subtotalCents, discountCents, shippingCents, totalCents: discounted + shippingCents };
}
`,
    },
  ],
  "task-05": [
    {
      path: "src/lib/analytics.ts",
      content: `import { toUtcDateKey } from "./date.ts";
import type { Order } from "../types.ts";

export function summarizeDailyRevenue(
  orders: Order[]
): Array<{ date: string; orderCount: number; revenueCents: number }> {
  const map = new Map<string, { orderCount: number; revenueCents: number }>();
  for (const order of orders) {
    if (order.status === "cancelled") continue;
    const date = toUtcDateKey(order.createdAt);
    const current = map.get(date) ?? { orderCount: 0, revenueCents: 0 };
    map.set(date, {
      orderCount: current.orderCount + 1,
      revenueCents: current.revenueCents + order.totalCents,
    });
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({ date, ...stats }));
}
`,
    },
  ],
  "task-06": [
    {
      path: "src/components/ProductFilterBar.tsx",
      content: `import { cn } from "../lib/cn.ts";
import type { Product } from "../types.ts";

export interface ProductFilter {
  query: string;
  category: "all" | Product["category"];
  inStockOnly: boolean;
}

interface ProductFilterBarProps {
  value: ProductFilter;
  onChange: (next: ProductFilter) => void;
  className?: string;
}

export function ProductFilterBar({ value, onChange, className }: ProductFilterBarProps) {
  return (
    <div className={cn("filter-bar", className)}>
      <input
        type="text"
        data-testid="product-search-input"
        value={value.query}
        onChange={(e) => onChange({ ...value, query: e.target.value })}
      />
      <select
        data-testid="product-category-select"
        value={value.category}
        onChange={(e) =>
          onChange({ ...value, category: e.target.value as ProductFilter["category"] })
        }
      >
        <option value="all">All</option>
        <option value="apparel">Apparel</option>
        <option value="accessories">Accessories</option>
        <option value="stationery">Stationery</option>
      </select>
      <label>
        <input
          type="checkbox"
          data-testid="product-instock-checkbox"
          checked={value.inStockOnly}
          onChange={(e) => onChange({ ...value, inStockOnly: e.target.checked })}
        />
        In stock only
      </label>
    </div>
  );
}
`,
    },
  ],
  "task-07": [
    {
      path: "src/components/OrderCard.tsx",
      content: `import { formatUtcDate } from "../lib/date.ts";
import { formatCents } from "../lib/money.ts";
import type { Order } from "../types.ts";
import { Badge } from "./Badge.tsx";

interface OrderCardProps {
  order: Order;
  onCancel?: (orderId: string) => void;
}

export function OrderCard({ order, onCancel }: OrderCardProps) {
  return (
    <article data-testid="order-card" className="card">
      <div className="card-header">
        <div>
          <strong data-testid="order-id">{order.id}</strong>
          <div className="muted">
            {order.customerName} · {formatUtcDate(order.createdAt)}
          </div>
        </div>
        <Badge status={order.status} testId="order-status-badge" />
      </div>
      <div className="card-footer">
        <span className="muted">{order.items.length} item(s)</span>
        <strong data-testid="order-total">{formatCents(order.totalCents)}</strong>
        {order.status === "pending" && onCancel && (
          <button
            type="button"
            data-testid="order-cancel-btn"
            onClick={() => onCancel(order.id)}
          >
            Cancel
          </button>
        )}
      </div>
    </article>
  );
}
`,
    },
  ],
  "task-08": [
    {
      path: "src/components/CheckoutForm.tsx",
      content: `import { useState, type FormEvent } from "react";
import { cn } from "../lib/cn.ts";
import {
  CheckoutCustomerSchema,
  type CheckoutCustomerInput,
} from "../schemas/order.ts";

interface CheckoutFormProps {
  onSubmit: (input: CheckoutCustomerInput) => void | Promise<void>;
  isSubmitting?: boolean;
  className?: string;
}

export function CheckoutForm({ onSubmit, isSubmitting, className }: CheckoutFormProps) {
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = CheckoutCustomerSchema.safeParse({
      customerName,
      customerEmail,
      couponCode: couponCode || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid checkout input");
      return;
    }
    setError(null);
    void onSubmit(parsed.data);
  }

  return (
    <form data-testid="checkout-form" className={cn("stack", className)} onSubmit={handleSubmit}>
      <input
        data-testid="checkout-name-input"
        value={customerName}
        onChange={(e) => setCustomerName(e.target.value)}
      />
      <input
        data-testid="checkout-email-input"
        value={customerEmail}
        onChange={(e) => setCustomerEmail(e.target.value)}
      />
      <input
        data-testid="checkout-coupon-input"
        value={couponCode}
        onChange={(e) => setCouponCode(e.target.value)}
      />
      {error && <p data-testid="checkout-error">{error}</p>}
      <button type="submit" data-testid="checkout-submit-btn" disabled={Boolean(isSubmitting)}>
        Place order
      </button>
    </form>
  );
}
`,
    },
  ],
  "task-09": [
    {
      path: "src/server/app.ts",
      content: `import { Hono } from "hono";
import { z } from "zod";
import { fail, ok } from "../lib/http.ts";
import { applyDiscountCents } from "../lib/money.ts";
import { requireSession, type AppEnv } from "../middleware/auth.ts";
import { CheckoutCustomerSchema } from "../schemas/order.ts";
import { createStore, type Store } from "../store/memoryStore.ts";

const CreateOrderSchema = CheckoutCustomerSchema.extend({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
});

export function createApp(store: Store = createStore()) {
  const app = new Hono<AppEnv>();

  app.get("/api/health", (c) => ok(c, { status: "healthy" }));
  app.get("/api/products", (c) => ok(c, { items: store.products }));
  app.get("/api/orders", (c) => ok(c, { items: store.orders }));

  app.post("/api/orders", requireSession, async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return fail(c, 400, "VALIDATION_ERROR", parsed.error.issues[0]?.message ?? "Invalid order");
    }

    const resolved = parsed.data.items.map((it) => ({
      item: it,
      product: store.products.find((p) => p.id === it.productId),
    }));

    for (const entry of resolved) {
      if (!entry.product) {
        return fail(c, 404, "NOT_FOUND", \`Product \${entry.item.productId} not found\`);
      }
    }
    for (const entry of resolved) {
      if (entry.product!.stock < entry.item.quantity) {
        return fail(c, 409, "OUT_OF_STOCK", \`Insufficient stock for \${entry.product!.id}\`);
      }
    }

    let discountBps = 0;
    if (parsed.data.couponCode) {
      const code = parsed.data.couponCode.trim().toUpperCase();
      const coupon = store.coupons.find((cp) => cp.code === code);
      if (!coupon || !coupon.active) {
        return fail(c, 400, "INVALID_COUPON", "Invalid or inactive coupon code");
      }
      discountBps = coupon.discountBps;
    }

    for (const entry of resolved) {
      entry.product!.stock -= entry.item.quantity;
    }

    const orderItems = resolved.map((entry) => ({
      productId: entry.product!.id,
      name: entry.product!.name,
      quantity: entry.item.quantity,
      unitPriceCents: entry.product!.priceCents,
    }));
    const subtotalCents = orderItems.reduce(
      (sum, it) => sum + it.unitPriceCents * it.quantity,
      0
    );
    const discountCents = applyDiscountCents(subtotalCents, discountBps);
    const discounted = subtotalCents - discountCents;
    const shippingCents = discounted >= 5000 ? 0 : 500;

    const order = {
      id: \`ord-\${1001 + store.orders.length}\`,
      userId: c.get("userId"),
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      items: orderItems,
      subtotalCents,
      discountCents,
      shippingCents,
      totalCents: discounted + shippingCents,
      status: "pending" as const,
      createdAt: new Date().toISOString(),
    };
    store.orders.push(order);
    return ok(c, { order }, 201);
  });

  return app;
}
`,
    },
  ],
  "task-10": [
    {
      path: "src/components/RevenueSummary.tsx",
      content: `import { cn } from "../lib/cn.ts";
import { formatCents } from "../lib/money.ts";
import type { Order } from "../types.ts";

interface RevenueSummaryProps {
  orders: Order[];
  className?: string;
}

export function RevenueSummary({ orders, className }: RevenueSummaryProps) {
  const active = orders.filter((o) => o.status !== "cancelled");
  const count = active.length;
  const totalCents = active.reduce((sum, o) => sum + o.totalCents, 0);
  const aovCents = count === 0 ? 0 : Math.round(totalCents / count);

  return (
    <section className={cn("panel", className)}>
      {count === 0 && <div data-testid="revenue-empty">No completed orders yet.</div>}
      <div data-testid="revenue-count">{count}</div>
      <div data-testid="revenue-total">{formatCents(totalCents)}</div>
      <div data-testid="revenue-aov">{formatCents(aovCents)}</div>
    </section>
  );
}
`,
    },
  ],
};

describe("parseGeminiFilesJson", () => {
  it("parses valid payloads and flags malformed JSON", () => {
    const ok = parseGeminiFilesJson(
      JSON.stringify({ files: [{ path: "src/a.ts", content: "export const x = 1;" }] })
    );
    expect(ok.parseError).toBeUndefined();
    expect(ok.generatedFiles).toHaveLength(1);

    const bad = parseGeminiFilesJson("{not json");
    expect(bad.parseError).toBeTruthy();
    expect(bad.generatedFiles).toEqual([]);
  });
});

describe("all 10 benchmark tasks pass with reference solutions", () => {
  for (const task of tasks) {
    it(
      `${task.id} (${task.title}) passes its test suite`,
      async () => {
        const files = REFERENCE_SOLUTIONS[task.id];
        expect(files).toBeDefined();
        const res = await runTaskInSandbox({
          rootDir,
          appDir,
          taskId: task.id,
          testFilePath: join(rootDir, task.testFile),
          generatedFiles: files,
        });
        expect(res.errorSummary).toBeUndefined();
        expect(res.passed).toBe(true);
      },
      60_000
    );
  }
});

