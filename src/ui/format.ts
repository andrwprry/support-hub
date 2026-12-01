export function relativeTime(iso: string, now = Date.now()): string {
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

export const OUTCOME_LABEL: Record<string, string> = {
  reply_ready: "Reply ready",
  check_configuration: "Check configuration",
  needs_clarification: "Clarification needed",
  escalate: "Escalation recommended",
};

export const CONFIDENCE_LABEL: Record<string, string> = { high: "High", medium: "Moderate", low: "Low" };

export const TOOL_LABEL: Record<string, string> = {
  "prefetch:get_ticket": "Read the ticket",
  "prefetch:get_account": "Read the CRM account",
  search_similar_tickets: "Searched similar resolved tickets",
  search_help_center: "Searched the help center",
  get_article: "Read article",
  list_calls: "Listed calls",
  search_call_transcripts: "Searched call transcripts",
  "prefetch:get_article": "Read article",
  read_linked_ticket: "Read ticket",
};
