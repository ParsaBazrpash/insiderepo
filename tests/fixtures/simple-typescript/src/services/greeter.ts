export interface GreetingTarget {
  name: string;
}

export type Greeting = string;

export function formatName(name: string): string {
  return name.trim();
}

export class BaseGreeter {
  protected prefix = "Hello";
}

export class Greeter extends BaseGreeter {
  greet(name: string): Greeting {
    return `${this.prefix}, ${name}`;
  }
}
