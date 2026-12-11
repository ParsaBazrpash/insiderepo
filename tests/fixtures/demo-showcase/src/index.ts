import { createUser, listUsers } from "./services/users";

export function bootstrap() {
  return { users: listUsers(), createUser };
}
