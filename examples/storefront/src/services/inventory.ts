import { decrementStock } from "@/db/products-repository";
import { getProduct } from "./catalog";

export async function reserveStock(productId: string, quantity: number) {
  const product = await getProduct(productId);
  if (!product || product.stock < quantity)
    throw new Error(`Not enough stock for ${productId}`);
  await decrementStock(productId, quantity);
}
