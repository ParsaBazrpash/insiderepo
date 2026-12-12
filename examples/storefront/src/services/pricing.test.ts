import { describe, expect, it } from "vitest";
import { money } from "@/lib/money";
import { calculateTotal } from "./pricing";

describe("calculateTotal", () => {
  it("applies promotions before tax", () => {
    const result = calculateTotal({
      id: "c1",
      promoCode: "WELCOME10",
      lines: [{ productId: "p1", unitPrice: money(1000), quantity: 2 }],
    });
    expect(result.label).toBe("$19.44");
  });
});
