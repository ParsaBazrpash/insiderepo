import { money, type Money } from "@/lib/money";
import { calculateTotal } from "./pricing";

export type CartLine = {
  productId: string;
  unitPrice: Money;
  quantity: number;
};
export type Cart = { id: string; lines: CartLine[]; promoCode?: string };

const carts = new Map<string, Cart>();

export function getCart(id: string): Cart {
  const existing = carts.get(id);
  if (existing) return existing;
  const cart: Cart = { id, lines: [] };
  carts.set(id, cart);
  return cart;
}

export function addLine(cartId: string, line: CartLine) {
  const cart = getCart(cartId);
  cart.lines.push(line);
  return { cart, total: calculateTotal(cart) };
}

export function subtotal(cart: Cart): Money {
  return money(
    cart.lines.reduce(
      (sum, line) => sum + line.unitPrice.cents * line.quantity,
      0,
    ),
  );
}
