import { audit } from "./telemetry";

export function normalizeName(name: string): string {
  audit("normalize-name");
  return name.trim();
}
