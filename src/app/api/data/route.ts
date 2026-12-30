import { getDashboardData } from "@/lib/data";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json(await getDashboardData());
  } catch (error) {
    console.error("Failed to load dashboard data", error);
    return NextResponse.json({ error: "Unable to load workspace data." }, { status: 500 });
  }
}
