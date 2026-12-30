import { getStore } from "@/lib/storage";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    await (await getStore()).resetProjectData();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Failed to reset project data", error);
    return NextResponse.json({ error: "Unable to reset project data." }, { status: 500 });
  }
}
