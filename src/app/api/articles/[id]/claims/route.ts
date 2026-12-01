import { NextResponse } from "next/server";
import { z } from "zod";
import { ActionError, getDraft, updateClaim } from "@/services/articles";

const Body = z.object({ claimId: z.string().regex(/^C\d{1,4}$/), removed: z.boolean().optional(), acknowledged: z.boolean().optional() }).strict();

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const id = (await params).id;
  try {
    await updateClaim(id, parsed.data.claimId, parsed.data);
    return NextResponse.json(getDraft(id));
  } catch (e) {
    if (e instanceof ActionError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
