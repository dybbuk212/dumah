import { NextResponse } from "next/server";
import { runDomainVerification } from "@/lib/mail/domain-flow";
import { getStore } from "@/lib/storage";
import { isUniqueViolation, isValidDomain, readJsonBody, stringField } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const domain = stringField(parsed.body.domain).toLowerCase();
  if (!isValidDomain(domain)) {
    return NextResponse.json({ error: "Please enter a valid domain, e.g. mail.example.com." }, { status: 400 });
  }

  try {
    const store = await getStore();
    const created = await store.createDomain(domain);
    // Ask the provider for the DNS records right away. A failure here must not lose the domain.
    const flow = await runDomainVerification(store, created);
    const record = flow.ok ? flow.domain : created;
    return NextResponse.json({ ...record, detail: flow.ok ? flow.detail : flow.error, dnssec: flow.dnssec }, { status: 201 });
  } catch (error) {
    if (isUniqueViolation(error)) return NextResponse.json({ error: "This domain is already added." }, { status: 409 });
    console.error("Failed to add domain", error);
    return NextResponse.json({ error: "Unable to add domain." }, { status: 500 });
  }
}
