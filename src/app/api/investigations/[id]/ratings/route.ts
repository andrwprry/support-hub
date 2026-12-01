import { NextResponse } from "next/server";
import { z } from "zod";
import { DEV_USER_ID } from "@/config/app";
import { saveRating } from "@/services/feedback";

const Body = z.object({
  helpful: z.boolean().optional(),
  comment: z.string().max(2000).optional(),
  findingId: z.string().regex(/^F\d{1,4}$/).optional(),
  correction: z.string().max(2000).optional(),
}).refine((b) => b.helpful !== undefined || b.comment || b.correction, "Empty rating");

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid rating" }, { status: 400 });
  const id = saveRating({ ...parsed.data, investigationId: (await params).id, userId: DEV_USER_ID });
  return id ? NextResponse.json({ id }) : NextResponse.json({ error: "Not found" }, { status: 404 });
}
