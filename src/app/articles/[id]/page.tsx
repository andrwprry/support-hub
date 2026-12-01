import { notFound } from "next/navigation";
import { getDraft } from "@/services/articles";
import { ArticleReview } from "@/ui/articles/ArticleReview";

export const dynamic = "force-dynamic";

export default async function ArticlePage({ params }: { params: Promise<{ id: string }> }) {
  const view = getDraft((await params).id);
  if (!view) notFound();
  return <ArticleReview initial={view} />;
}
