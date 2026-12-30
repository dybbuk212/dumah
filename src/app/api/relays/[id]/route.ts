import { getStore } from "@/lib/storage";
import { parseId, readJsonBody, stringField } from "@/lib/validate";
import type { RelayInput, RelayProvider, RelayTransport } from "@/lib/types";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ id: string }> };

const PROVIDERS: RelayProvider[] = ["ses", "postmark", "resend", "powermta"];
const TRANSPORTS: RelayTransport[] = ["http", "smtp-bridge"];

export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const relayId = parseId(id);
  if (!relayId) return NextResponse.json({ error: "Invalid relay id." }, { status: 400 });

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });

  const input: Partial<RelayInput> = {};
  const name = stringField(parsed.body.name);
  if (name) {
    if (name.length > 100) return NextResponse.json({ error: "Relay name must be at most 100 characters." }, { status: 400 });
    input.name = name;
  }
  if (PROVIDERS.includes(String(parsed.body.provider) as RelayProvider)) input.provider = String(parsed.body.provider) as RelayProvider;
  if (TRANSPORTS.includes(String(parsed.body.transport) as RelayTransport)) input.transport = String(parsed.body.transport) as RelayTransport;
  for (const key of ["endpoint", "region", "poolName", "authSecretRef", "secretRef"] as const) {
    const value = stringField(parsed.body[key]);
    if (value) input[key] = value;
  }
  if (typeof parsed.body.maxMessagesPerSecond === "number") input.maxMessagesPerSecond = Math.max(0, Math.floor(parsed.body.maxMessagesPerSecond));
  if (typeof parsed.body.enabled === "boolean") input.enabled = parsed.body.enabled;

  if (Object.keys(input).length === 0) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });

  try {
    const relay = await (await getStore()).updateRelay(relayId, input);
    if (!relay) return NextResponse.json({ error: "Relay not found." }, { status: 404 });
    return NextResponse.json(relay);
  } catch (error) {
    console.error("Failed to update relay", error);
    return NextResponse.json({ error: "Unable to update relay." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  const relayId = parseId(id);
  if (!relayId) return NextResponse.json({ error: "Invalid relay id." }, { status: 400 });

  try {
    const removed = await (await getStore()).deleteRelay(relayId);
    if (!removed) return NextResponse.json({ error: "Relay not found." }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to delete relay", error);
    return NextResponse.json({ error: "Unable to delete relay." }, { status: 500 });
  }
}
