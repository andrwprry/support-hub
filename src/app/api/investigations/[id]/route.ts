import { NextResponse } from "next/server";
import { getInvestigation } from "@/services/investigations";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const view = getInvestigation((await params).id);
  return view ? NextResponse.json(view) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
