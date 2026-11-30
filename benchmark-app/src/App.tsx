import { useMemo } from "react";
import { OrderCard } from "./components/OrderCard.tsx";
import { ProductList } from "./components/ProductList.tsx";
import { createStore } from "./store/memoryStore.ts";

export function App() {
  const store = useMemo(() => createStore(), []);

  return (
    <div className="page">
      <header className="hero">
        <span className="eyebrow">OrderDesk Benchmark App</span>
        <h1>Campus Merch &amp; Order Console</h1>
        <p className="muted">
          Minimal TypeScript + React + Hono storefront used to benchmark AGENTS.md impact.
        </p>
      </header>

      <main className="layout">
        <section className="panel">
          <h2>Catalog</h2>
          <ProductList products={store.products} />
        </section>

        <section className="panel">
          <h2>Recent Orders</h2>
          <div className="stack">
            {store.orders.map((order) => (
              <OrderCard key={order.id} order={order} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;

