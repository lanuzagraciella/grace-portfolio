export interface OrderData {
  ref: string;
  number: string;
  status: "pending" | "paid" | "failed";
  test: boolean;
  createdAt: string;
  paidAt?: string;
  paymentSummary?: { method: string; last4?: string };
  lines: { id: string; name: string; qty: number; unitCents: number; lineCents: number }[];
  subtotalCents: number;
  discounts: { id: string; label: string; amountCents: number }[];
  discountCents: number;
  totalCents: number;
  currency: string;
  deliverables: { itemId: string; name: string; kind: "file" | "link"; href: string; label: string; instructions?: string }[];
}
