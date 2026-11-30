import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CheckoutForm } from "../src/components/CheckoutForm.tsx";

describe("task-08: CheckoutForm", () => {
  it("validates with CheckoutCustomerSchema and calls onSubmit on valid input", () => {
    const onSubmit = vi.fn();
    render(<CheckoutForm onSubmit={onSubmit} />);

    fireEvent.change(screen.getByTestId("checkout-name-input"), {
      target: { value: "A" },
    });
    fireEvent.change(screen.getByTestId("checkout-email-input"), {
      target: { value: "not-an-email" },
    });
    fireEvent.submit(screen.getByTestId("checkout-form"));

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByTestId("checkout-error")).toBeInTheDocument();

    fireEvent.change(screen.getByTestId("checkout-name-input"), {
      target: { value: "Linh Pham" },
    });
    fireEvent.change(screen.getByTestId("checkout-email-input"), {
      target: { value: "linh@hcmus.edu.vn" },
    });
    fireEvent.change(screen.getByTestId("checkout-coupon-input"), {
      target: { value: "WELCOME10" },
    });
    fireEvent.submit(screen.getByTestId("checkout-form"));

    expect(screen.queryByTestId("checkout-error")).not.toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith({
      customerName: "Linh Pham",
      customerEmail: "linh@hcmus.edu.vn",
      couponCode: "WELCOME10",
    });
  });

  it("disables submit button when isSubmitting is true", () => {
    render(<CheckoutForm onSubmit={vi.fn()} isSubmitting />);
    expect(screen.getByTestId("checkout-submit-btn")).toBeDisabled();
  });
});
