import { describe, expect, it } from "vitest";
import { placeOrder } from "./checkout";

describe("placeOrder", () => {
  it("rejects an empty cart", async () => {
    await expect(placeOrder("empty")).rejects.toThrow("Cart is empty");
  });
});
