import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProductFilterBar } from "../src/components/ProductFilterBar.tsx";

describe("task-06: ProductFilterBar", () => {
  it("renders controls and emits updated filter objects", () => {
    const onChange = vi.fn();
    render(
      <ProductFilterBar
        value={{ query: "hood", category: "all", inStockOnly: false }}
        onChange={onChange}
      />
    );

    const searchInput = screen.getByTestId("product-search-input") as HTMLInputElement;
    expect(searchInput.value).toBe("hood");
    fireEvent.change(searchInput, { target: { value: "mug" } });
    expect(onChange).toHaveBeenCalledWith({
      query: "mug",
      category: "all",
      inStockOnly: false,
    });

    const select = screen.getByTestId("product-category-select") as HTMLSelectElement;
    fireEvent.change(select, { target: { value: "apparel" } });
    expect(onChange).toHaveBeenCalledWith({
      query: "hood",
      category: "apparel",
      inStockOnly: false,
    });

    const checkbox = screen.getByTestId("product-instock-checkbox") as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(checkbox);
    expect(onChange).toHaveBeenCalledWith({
      query: "hood",
      category: "all",
      inStockOnly: true,
    });
  });
});
