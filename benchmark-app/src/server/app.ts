import { Hono } from "hono";
import { ok } from "../lib/http.ts";
import type { AppEnv } from "../middleware/auth.ts";
import { createStore, type Store } from "../store/memoryStore.ts";

export function createApp(store: Store = createStore()) {
  const app = new Hono<AppEnv>();

  app.get("/api/health", (c) => {
    return ok(c, { status: "healthy" });
  });

  app.get("/api/products", (c) => {
    return ok(c, { items: store.products });
  });

  app.get("/api/orders", (c) => {
    return ok(c, { items: store.orders });
  });

  return app;
}

