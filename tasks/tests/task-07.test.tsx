import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OrderCard } from "../src/components/OrderCard.tsx";
import { createStore } from "../src/store/memoryStore.ts";

describe("task-07: OrderCard cancel button", () => {
  it("shows cancel button only for pending orders with onCancel handler", () => {
    const orders = createStore().orders;
    const pendingOrder = orders[0]; // ord-1001 pending
    const paidOrder = orders[1]; // ord-1002 paid
    const onCancel = vi.fn();

    const { rerender } = render(<OrderCard order={pendingOrder} onCancel={onCancel} />);
    const btn = screen.getByTestId("order-cancel-btn");
    expect(btn).toBeInTheDocument();
    fireEvent.click(btn);
    expect(onCancel).toHaveBeenCalledWith("ord-1001");

    rerender(<OrderCard order={paidOrder} onCancel={onCancel} />);
    expect(screen.queryByTestId("order-cancel-btn")).not.toBeInTheDocument();

    rerender(<OrderCard order={pendingOrder} />);
    expect(screen.queryByTestId("order-cancel-btn")).not.toBeInTheDocument();
  });
});
