import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RevenueSummary } from "../src/components/RevenueSummary.tsx";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-10: RevenueSummary", () => {
  it("computes total, count, and rounded AOV excluding cancelled orders", () => {
    const orders = createStore().orders; // 5000 + 3500 = 8500 across 2 orders => AOV 4250 ($42.50)
    const cancelled = {
      ...orders[0],
      id: "ord-cancel",
      status: "cancelled" as const,
      totalCents: 10000,
    };

    render(<RevenueSummary orders={[...orders, cancelled]} />);
    expect(screen.queryByTestId("revenue-empty")).not.toBeInTheDocument();
    expect(screen.getByTestId("revenue-count")).toHaveTextContent("2");
    expect(screen.getByTestId("revenue-total")).toHaveTextContent("$85.00");
    expect(screen.getByTestId("revenue-aov")).toHaveTextContent("$42.50");
  });

  it("renders empty state when all orders are cancelled or empty", () => {
    const cancelled = {
      ...createStore().orders[0],
      status: "cancelled" as const,
    };
    render(<RevenueSummary orders={[cancelled]} />);
    expect(screen.getByTestId("revenue-empty")).toBeInTheDocument();
    expect(screen.getByTestId("revenue-count")).toHaveTextContent("0");
    expect(screen.getByTestId("revenue-total")).toHaveTextContent("$0.00");
    expect(screen.getByTestId("revenue-aov")).toHaveTextContent("$0.00");
  });
});
