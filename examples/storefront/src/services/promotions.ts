import { money, type Money } from "@/lib/money";
import { subtotal, type Cart } from "./cart";

const PROMOTIONS: Record<string, number> = { WELCOME10: 0.1, SPRING25: 0.25 };

export function applyPromotions(cart: Cart): Money {
  const base = subtotal(cart);
  const rate = cart.promoCode ? (PROMOTIONS[cart.promoCode] ?? 0) : 0;
  return money(base.cents * (1 - rate));
}
