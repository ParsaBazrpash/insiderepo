import { listProducts } from "@/services/catalog";

export async function GET() {
  return Response.json(await listProducts());
}
