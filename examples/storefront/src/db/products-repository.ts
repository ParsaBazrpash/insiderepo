import { query } from "./client";

export type ProductRow = {
  id: string;
  name: string;
  price_cents: number;
  stock: number;
};

export async function findProducts() {
  return query<ProductRow>("select * from products order by name");
}

export async function findProduct(id: string) {
  const rows = await query<ProductRow>("select * from products where id = $1", [
    id,
  ]);
  return rows[0];
}

export async function decrementStock(id: string, quantity: number) {
  await query("update products set stock = stock - $2 where id = $1", [
    id,
    quantity,
  ]);
}
