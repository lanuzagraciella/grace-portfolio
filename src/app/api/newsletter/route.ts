import { NextResponse } from "next/server";
import { newsletterSchema } from "@/lib/forms";
import { appendLocal, clientIp, rateLimited } from "@/lib/inbox";

export async function POST(req: Request) {
  const parsed = newsletterSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid", issues: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  if (parsed.data.website) return NextResponse.json({ ok: true });
  if (rateLimited(`news:${clientIp(req)}`)) return NextResponse.json({ error: "slow_down" }, { status: 429 });
  try {
    // Swap for your email platform (Kit, Buttondown, MailerLite...) once chosen.
    await appendLocal("subscribers", {
      email: parsed.data.email,
      source: parsed.data.source ?? "site",
      consentAt: new Date().toISOString(),
      consentText: "Yes, email me new goodies, freebies and blog posts. I can unsubscribe any time.",
    });
  } catch {
    return NextResponse.json({ error: "not_configured", message: "Newsletter sign-ups open soon!" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
