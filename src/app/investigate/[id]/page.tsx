import { notFound } from "next/navigation";
import { getInvestigation } from "@/services/investigations";
import { InvestigationScreen } from "@/ui/investigation/InvestigationScreen";

export const dynamic = "force-dynamic";

export default async function InvestigationPage({ params }: { params: Promise<{ id: string }> }) {
  const view = getInvestigation((await params).id);
  if (!view) notFound();
  return <InvestigationScreen initial={view} />;
}
