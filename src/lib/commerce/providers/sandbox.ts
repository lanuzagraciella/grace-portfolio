import "server-only";
import type { PaymentProvider } from "../provider";

/**
 * Development-only test checkout. It sends the shopper to /checkout/sandbox,
 * a page clearly labelled TEST where you choose "approve" or "decline".
 * That page posts to /api/sandbox/pay, which plays the role a provider
 * webhook plays in production: the server marks the order paid, and only
 * then does the receipt printer run. No money moves.
 */
export const sandboxProvider: PaymentProvider = {
  id: "sandbox",
  label: "Sandbox (test mode)",
  async createCheckout(order) {
    return { redirectUrl: `/checkout/sandbox?ref=${encodeURIComponent(order.ref)}` };
  },
};
