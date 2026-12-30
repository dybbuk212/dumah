import { getStore } from "@/lib/storage";
import { readJsonBody, stringField } from "@/lib/validate";
import type { RelayInput, RelayProvider, RelayTransport } from "@/lib/types";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const PROVIDERS: RelayProvider[] = ["ses", "postmark", "resend", "powermta"];
const TRANSPORTS: RelayTransport[] = ["http", "smtp-bridge"];

export async function POST(request: Request) {
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const name = stringField(parsed.body.name);
  const provider = String(parsed.body.provider ?? "");
  const transport = String(parsed.body.transport ?? "http");
  const endpoint = stringField(parsed.body.endpoint);
  const region = stringField(parsed.body.region) || null;
  const poolName = stringField(parsed.body.poolName) || null;
  const authSecretRef = stringField(parsed.body.authSecretRef);
  const secretRef = stringField(parsed.body.secretRef) || null;
  const maxMessagesPerSecond = typeof parsed.body.maxMessagesPerSecond === "number" ? parsed.body.maxMessagesPerSecond : 0;

  if (name.length === 0 || name.length > 100) {
    return NextResponse.json({ error: "Relay name must be 1-100 characters." }, { status: 400 });
  }
  if (!PROVIDERS.includes(provider as RelayProvider)) {
    return NextResponse.json({ error: "Provider must be ses, postmark, resend or powermta." }, { status: 400 });
  }
  if (!TRANSPORTS.includes(transport as RelayTransport)) {
    return NextResponse.json({ error: "Transport must be http or smtp-bridge." }, { status: 400 });
  }
  if (authSecretRef.length === 0 || authSecretRef.length > 100) {
    return NextResponse.json({ error: "authSecretRef must name the secret that holds the credential (1-100 characters)." }, { status: 400 });
  }
  if (endpoint.length > 500) {
    return NextResponse.json({ error: "Endpoint is too long." }, { status: 400 });
  }

  const input: RelayInput = {
    name,
    provider: provider as RelayProvider,
    transport: transport as RelayTransport,
    endpoint,
    region,
    poolName,
    authSecretRef,
    secretRef,
    maxMessagesPerSecond: Math.max(0, Math.floor(maxMessagesPerSecond)),
    enabled: parsed.body.enabled !== false,
  };

  try {
    const relay = await (await getStore()).createRelay(input);
    return NextResponse.json(relay, { status: 201 });
  } catch (error) {
    console.error("Failed to create relay", error);
    return NextResponse.json({ error: "Unable to create relay." }, { status: 500 });
  }
}
