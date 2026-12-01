import { NextResponse } from "next/server";
import { ActionError, approveDraft, getDraft } from "@/services/articles";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  try {
    approveDraft(id);
    return NextResponse.json(getDraft(id));
  } catch (e) {
    if (e instanceof ActionError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
