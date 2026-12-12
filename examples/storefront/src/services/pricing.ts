import { formatMoney, money } from "@/lib/money";
import type { Cart } from "./cart";
import { applyPromotions } from "./promotions";

export const TAX_RATE = 0.08;

export function calculateTotal(cart: Cart) {
  const discounted = applyPromotions(cart);
  const tax = money(discounted.cents * TAX_RATE);
  const total = money(discounted.cents + tax.cents);
  return { total, tax, label: formatMoney(total) };
}
