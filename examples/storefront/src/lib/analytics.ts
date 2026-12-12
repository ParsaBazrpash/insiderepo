import { track } from "@/lib/tracking";
import { logEvent } from "./logger";

export function recordPurchase(orderId: string, totalCents: number) {
  logEvent("purchase", { orderId, totalCents });
  track("purchase", { orderId });
}
