import { z } from "zod";
import { getProduct } from "@/services/catalog";
import { addLine, getCart } from "@/services/cart";

const AddLine = z.object({
  cartId: z.string(),
  productId: z.string(),
  quantity: z.number().int().positive(),
});

export function GET(request: Request) {
  const cartId = new URL(request.url).searchParams.get("cartId") ?? "guest";
  return Response.json(getCart(cartId));
}

export async function POST(request: Request) {
  const input = AddLine.parse(await request.json());
  const product = await getProduct(input.productId);
  if (!product)
    return Response.json({ error: "Unknown product" }, { status: 404 });
  return Response.json(
    addLine(input.cartId, {
      productId: product.id,
      unitPrice: product.price,
      quantity: input.quantity,
    }),
  );
}
