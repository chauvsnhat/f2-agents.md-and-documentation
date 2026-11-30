import { formatUtcDate } from "../lib/date.ts";
import { formatCents } from "../lib/money.ts";
import type { Order } from "../types.ts";
import { Badge } from "./Badge.tsx";

interface OrderCardProps {
  order: Order;
}

export function OrderCard({ order }: OrderCardProps) {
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
      </div>
    </article>
  );
}

