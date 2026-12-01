import { NextResponse } from "next/server";
import { getDraft } from "@/services/articles";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const v = getDraft((await params).id);
  return v ? NextResponse.json(v) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
