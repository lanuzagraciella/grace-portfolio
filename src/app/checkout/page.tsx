import type { Metadata } from "next";
import { BasketReview } from "@/components/cart/BasketReview";

export const metadata: Metadata = { title: "Your basket", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="grid-paper min-h-[70vh] px-4 py-12">
      <BasketReview />
    </div>
  );
}
