import type { Metadata } from "next";
import { GroceryStore } from "@/components/grocery/GroceryStore";

export const metadata: Metadata = {
  title: "The Little Digital Grocery",
  description: "Shop illustrated grocery stickers by dragging them into a little olive basket.",
};

export default function GroceryPage() {
  return <GroceryStore />;
}
