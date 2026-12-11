export async function GET() {
  return Response.json({ id: "example" });
}

export async function DELETE() {
  return new Response(null, { status: 204 });
}
