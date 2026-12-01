import { NextResponse } from "next/server";
import { DEV_USER_ID } from "@/config/app";
import { ActionError, previewPublish } from "@/services/articles";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    return NextResponse.json(previewPublish((await params).id, DEV_USER_ID));
  } catch (e) {
    if (e instanceof ActionError) return NextResponse.json({ error: e.message }, { status: 409 });
    throw e;
  }
}
