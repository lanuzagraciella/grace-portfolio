import { Suspense } from "react";
import { DigitalClock } from "@/components/widgets/Widgets";

export const metadata = { title: "Widget", robots: { index: false } };

export default function Page() {
  return <Suspense><DigitalClock /></Suspense>;
}
