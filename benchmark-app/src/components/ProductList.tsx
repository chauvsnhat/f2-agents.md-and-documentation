import { formatCents } from "../lib/money.ts";
import type { Product } from "../types.ts";

interface ProductListProps {
  products: Product[];
}

export function ProductList({ products }: ProductListProps) {
  if (products.length === 0) {
    return (
      <p data-testid="product-empty" className="muted">
        No matching products.
      </p>
    );
  }

  return (
    <div className="grid" data-testid="product-list">
      {products.map((product) => (
        <div key={product.id} className="card" data-testid="product-card">
          <div className="card-header">
            <strong>{product.name}</strong>
            <span className="tag">{product.category}</span>
          </div>
          <div className="card-footer">
            <span>{formatCents(product.priceCents)}</span>
            <span className={product.stock > 0 ? "muted" : "danger-text"}>
              {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

