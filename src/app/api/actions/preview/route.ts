import { NextResponse } from "next/server";
import { z } from "zod";
import { DEV_USER_ID } from "@/config/app";
import { ActionError, previewPrivateNote } from "@/services/actions";

const Body = z.object({ investigationId: z.string().max(64), body: z.string().min(1).max(6000) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    return NextResponse.json(await previewPrivateNote({ ...parsed.data, userId: DEV_USER_ID }));
  } catch (e) {
    if (e instanceof ActionError) return NextResponse.json({ error: e.message, code: e.code }, { status: 400 });
    throw e;
  }
}
