import { formatMoney } from "@/lib/money";
import type { Product } from "@/services/catalog";

export function ProductCard({ product }: { product: Product }) {
  return (
    <article>
      <h2>{product.name}</h2>
      <p>{formatMoney(product.price)}</p>
      <p>{product.stock > 0 ? "In stock" : "Sold out"}</p>
    </article>
  );
}
