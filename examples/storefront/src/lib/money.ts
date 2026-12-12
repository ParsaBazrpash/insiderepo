export type Money = { cents: number; currency: "USD" | "EUR" };

export function money(cents: number, currency: Money["currency"] = "USD") {
  return { cents: Math.round(cents), currency };
}

export function addMoney(left: Money, right: Money): Money {
  return money(left.cents + right.cents, left.currency);
}

export function formatMoney(value: Money): string {
  const symbol = value.currency === "USD" ? "$" : "€";
  return `${symbol}${(value.cents / 100).toFixed(2)}`;
}
