import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const publicKey = await (await getStore()).rollPublicKey();
    return NextResponse.json({ publicKey });
  } catch (error) {
    console.error("Failed to roll public key", error);
    return NextResponse.json({ error: "Unable to roll public key." }, { status: 500 });
  }
}
