import { Greeter, formatName } from "./services";

export const normalize = (name: string) => formatName(name);

export function main(name: string): string {
  const greeter = new Greeter();
  return greeter.greet(normalize(name));
}

export async function loadGreeter() {
  return import("./services/greeter");
}
