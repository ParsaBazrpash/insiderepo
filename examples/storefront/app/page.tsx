import { listProducts } from "@/services/catalog";
import { ProductCard } from "./components/ProductCard";

export default async function HomePage() {
  const products = await listProducts();
  return (
    <main>
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </main>
  );
}
