"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { createInvestigation, runStoredInvestigation } from "@/services/investigations";

const DEV_USER = "dev-user";

export async function startInvestigation(formData: FormData) {
  const ticketId = String(formData.get("ticketId") ?? "").trim();
  if (!ticketId) redirect("/investigate?error=missing-ticket");
  const id = createInvestigation({ ticketId, extraContext: String(formData.get("extraContext") ?? ""), userId: DEV_USER });
  after(() => runStoredInvestigation(id));
  redirect(`/investigate/${id}`);
}
