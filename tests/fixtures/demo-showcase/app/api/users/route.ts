import { createUser, listUsers } from "../../../src/services/users";

export function GET() {
  return Response.json(listUsers());
}

export function POST() {
  return Response.json(createUser("New user"), { status: 201 });
}
