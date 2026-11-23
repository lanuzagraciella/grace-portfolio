import { getProviderById } from "@/lib/commerce/provider";

/** Real providers deliver payment confirmations here (signature-verified). */
export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const p = getProviderById(provider);
  if (!p?.handleWebhook) return new Response("Unknown provider", { status: 404 });
  return new Response(null, { status: await p.handleWebhook(req) });
}
