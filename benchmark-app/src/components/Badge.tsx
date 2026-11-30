import { cn } from "../lib/cn.ts";
import type { OrderStatus } from "../types.ts";

interface BadgeProps {
  status: OrderStatus;
  className?: string;
  testId?: string;
}

const STATUS_CLASS: Record<OrderStatus, string> = {
  pending: "badge-pending",
  paid: "badge-paid",
  cancelled: "badge-cancelled",
};

export function Badge({ status, className, testId }: BadgeProps) {
  return (
    <span
      data-testid={testId ?? "status-badge"}
      className={cn("badge", STATUS_CLASS[status], className)}
    >
      {status}
    </span>
  );
}

