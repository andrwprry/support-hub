import { NextResponse } from "next/server";
import { z } from "zod";
import { DEV_USER_ID } from "@/config/app";
import { ActionError, commitPrivateNote } from "@/services/actions";

// Only the preview id: the content that gets written is the content stored with the preview.
const Body = z.object({ previewId: z.string().max(64), acknowledgeFlags: z.boolean() }).strict();

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    return NextResponse.json(await commitPrivateNote({ ...parsed.data, userId: DEV_USER_ID }));
  } catch (e) {
    if (e instanceof ActionError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.code === "write_failed" ? 502 : 409 });
    throw e;
  }
}
