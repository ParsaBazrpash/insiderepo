import { findProduct, findProducts } from "@/db/products-repository";
import { money, type Money } from "@/lib/money";

export type Product = { id: string; name: string; price: Money; stock: number };

export async function listProducts(): Promise<Product[]> {
  const rows = await findProducts();
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    price: money(row.price_cents),
    stock: row.stock,
  }));
}

export async function getProduct(id: string): Promise<Product | undefined> {
  const row = await findProduct(id);
  if (!row) return undefined;
  return {
    id: row.id,
    name: row.name,
    price: money(row.price_cents),
    stock: row.stock,
  };
}
