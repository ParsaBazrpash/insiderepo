import type { User } from "../../src/services/users";

export function UserCard({ user }: { user: User }) {
  return <article>{user.name}</article>;
}
