import { notFound } from "next/navigation";
import { getInvestigation, getTicketThread } from "@/services/investigations";
import { InvestigationScreen } from "@/ui/investigation/InvestigationScreen";

export const dynamic = "force-dynamic";

export default async function InvestigationPage({ params }: { params: Promise<{ id: string }> }) {
  const view = getInvestigation((await params).id);
  if (!view) notFound();
  const ticket = await getTicketThread(view.ticketId);
  return <InvestigationScreen initial={view} ticket={ticket} />;
}
