import { normalizeName } from "./format";

export function audit(event: string): string {
  return event === "preview" ? normalizeName(event) : event;
}
