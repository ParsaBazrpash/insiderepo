import { placeOrder } from "@/services/checkout";

export async function POST(request: Request) {
  const { cartId } = (await request.json()) as { cartId: string };
  return Response.json(await placeOrder(cartId), { status: 201 });
}
