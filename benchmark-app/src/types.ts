export type OrderStatus = "pending" | "paid" | "cancelled";

export interface Product {
  id: string;
  name: string;
  category: "apparel" | "accessories" | "stationery";
  priceCents: number;
  stock: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  items: OrderItem[];
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  status: OrderStatus;
  createdAt: string; // UTC ISO 8601
}

export interface Coupon {
  code: string;
  discountBps: number; // 100 = 1%, 1500 = 15%
  active: boolean;
}

export interface CartCalculation {
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
}

