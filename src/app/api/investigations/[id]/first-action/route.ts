import { NextResponse } from "next/server";
import { z } from "zod";
import { recordFirstAction } from "@/services/investigations";

const Body = z.object({ action: z.enum(["copied_draft", "escalated", "dismissed"]) });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  recordFirstAction((await params).id, parsed.data.action);
  return NextResponse.json({ ok: true });
}
