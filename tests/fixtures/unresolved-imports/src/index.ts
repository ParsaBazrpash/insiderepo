import { missing } from "./does-not-exist";
export const result = missing;

const runtimeTarget = "./runtime-selected";
export async function loadAtRuntime() {
  return import(runtimeTarget);
}
