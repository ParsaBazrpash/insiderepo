import { normalizeName } from "../utils/format";

export interface User {
  id: number;
  name: string;
}

const users: User[] = [{ id: 1, name: "Ada" }];

export function listUsers(): User[] {
  return users;
}

export function createUser(name: string): User {
  const user = { id: users.length + 1, name: normalizeName(name) };
  users.push(user);
  return user;
}
