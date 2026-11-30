export function formatCents(cents: number): string {
  const negative = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const dollars = (abs / 100).toFixed(2);
  return negative ? `-$${dollars}` : `$${dollars}`;
}

export function applyDiscountCents(
  subtotalCents: number,
  discountBps: number
): number {
  if (subtotalCents <= 0 || discountBps <= 0) return 0;
  return Math.round((subtotalCents * discountBps) / 10_000);
}

