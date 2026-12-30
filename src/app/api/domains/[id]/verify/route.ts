import { NextResponse } from "next/server";
import { runDomainVerification } from "@/lib/mail/domain-flow";
import { getStore } from "@/lib/storage";
import { parseId } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const domainId = parseId(id);
  if (!domainId) return NextResponse.json({ error: "Invalid domain id." }, { status: 400 });

  try {
    const store = await getStore();
    const domain = await store.getDomain(domainId);
    if (!domain) return NextResponse.json({ error: "Domain not found." }, { status: 404 });

    const flow = await runDomainVerification(store, domain);
    if (!flow.ok) return NextResponse.json({ error: flow.error }, { status: flow.status });
    return NextResponse.json({ ...flow.domain, detail: flow.detail, dnssec: flow.dnssec });
  } catch (error) {
    console.error("Failed to verify domain", error);
    return NextResponse.json({ error: "Unable to verify domain." }, { status: 500 });
  }
}
