import { NextResponse } from "next/server";
import { contactSchema } from "@/lib/forms";
import { appendLocal, clientIp, rateLimited } from "@/lib/inbox";

export async function POST(req: Request) {
  const parsed = contactSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid", issues: parsed.error.flatten().fieldErrors }, { status: 400 });
  }
  const { website, startedAt, ...msg } = parsed.data;
  // Bots fill hidden fields and submit instantly. Pretend success so they learn nothing.
  if (website || Date.now() - startedAt < 3000) return NextResponse.json({ ok: true });
  if (rateLimited(`contact:${clientIp(req)}`)) {
    return NextResponse.json({ error: "slow_down", message: "That's a lot of messages! Try again in a few minutes." }, { status: 429 });
  }

  const key = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL;
  try {
    if (key && to && from) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from, to, reply_to: msg.email,
          subject: `[${msg.inquiry}] from ${msg.name}`,
          text: `${msg.message}\n\n— ${msg.name} <${msg.email}>`,
        }),
      });
      if (!r.ok) throw new Error(`resend ${r.status}`);
    } else {
      await appendLocal("messages", { ...msg, at: new Date().toISOString() });
    }
  } catch (e) {
    console.error("contact delivery failed", e);
    return NextResponse.json({ error: "delivery_failed", message: "My mailbox is being shy. Please try again later." }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
