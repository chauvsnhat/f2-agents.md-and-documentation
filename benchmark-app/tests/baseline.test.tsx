import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "../src/App.tsx";
import { createApp } from "../src/server/app.ts";
import { createStore } from "../src/store/memoryStore.ts";

describe("baseline app", () => {
  it("returns health and products using the standard envelope", async () => {
    const app = createApp(createStore());
    const health = await app.request("/api/health");
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true, data: { status: "healthy" } });

    const products = await app.request("/api/products");
    expect(products.status).toBe(200);
    const body = await products.json();
    expect(body.ok).toBe(true);
    expect(body.data.items).toHaveLength(4);
  });

  it("renders initial catalog and orders", () => {
    render(<App />);
    expect(screen.getByText("CS Dept Hoodie")).toBeInTheDocument();
    expect(screen.getByText("ord-1001")).toBeInTheDocument();
  });
});
