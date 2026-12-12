import { recordPurchase } from "@/lib/analytics";
import { getCart } from "./cart";
import { reserveStock } from "./inventory";
import { calculateTotal } from "./pricing";

export async function placeOrder(cartId: string) {
  const cart = getCart(cartId);
  if (cart.lines.length === 0) throw new Error("Cart is empty");
  for (const line of cart.lines)
    await reserveStock(line.productId, line.quantity);
  const { total, label } = calculateTotal(cart);
  const orderId = `order_${cartId}_${Date.now()}`;
  recordPurchase(orderId, total.cents);
  return { orderId, total, label };
}
