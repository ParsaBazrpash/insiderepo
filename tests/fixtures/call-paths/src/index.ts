import { helper, missing } from "./lib";

export function start(): number {
  helper();
  missing();
  console.log("not a local path");
  const target = { run: () => 1 };
  return target.run();
}
