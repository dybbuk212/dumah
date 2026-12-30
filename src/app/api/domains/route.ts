import { getStore } from "@/lib/storage";
import { badJson, readJson } from "@/lib/http";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const domainPattern = /^(?=.{4,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.[a-z0-9-]{1,63})+$/;

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (body === null) return badJson();
    const domain = String(body.domain ?? "").trim().toLowerCase();
    if (!domainPattern.test(domain)) {
      return NextResponse.json({ error: "Please enter a valid domain, e.g. mail.example.com." }, { status: 400 });
    }
    const created = await (await getStore()).createDomain(domain);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const message = String(error);
    if (message.includes("UNIQUE") || message.includes("duplicate key")) {
      return NextResponse.json({ error: "This domain is already added." }, { status: 409 });
    }
    console.error("Failed to add domain", error);
    return NextResponse.json({ error: "Unable to add domain." }, { status: 500 });
  }
}
