import "server-only";
import type { Order } from "./orders";
import { sandboxProvider } from "./providers/sandbox";

export interface PaymentProvider {
  id: string;
  label: string;
  /** Creates a hosted checkout for an already-priced server order. */
  createCheckout(order: Order, origin: string): Promise<{ redirectUrl: string }>;
  /**
   * Verifies a provider webhook (signature!) and calls markPaid / markFailed.
   * Must be idempotent. Returns the HTTP status to answer the provider with.
   */
  handleWebhook?(req: Request): Promise<number>;
}

/**
 * Returns the configured provider, or null when checkout is closed.
 * The sandbox is refused in production builds so a test checkout can never
 * hand out paid files on the live site.
 */
export function getProvider(): PaymentProvider | null {
  const id = process.env.COMMERCE_PROVIDER?.trim();
  if (id === "sandbox") {
    if (process.env.NODE_ENV !== "production") return sandboxProvider;
    // Hosted preview links may opt in to test checkout. The live site never can.
    const preview = process.env.VERCEL_ENV === "preview" && process.env.ALLOW_TEST_CHECKOUT === "1";
    return preview ? sandboxProvider : null;
  }
  // Real providers (Shopify / Stripe / Lemon Squeezy / Paddle) plug in here
  // once we confirm which one can pay out in your country.
  return null;
}

export function getProviderById(id: string): PaymentProvider | null {
  const p = getProvider();
  return p && p.id === id ? p : null;
}
