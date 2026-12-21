import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ conversation?: string }> }) {
  const user = await getCurrentUser();
  const { conversation } = await searchParams;
  const initialConversationId = typeof conversation === "string" && conversation.length <= 100 ? conversation : "";
  if (!user) redirect(`/signup?next=${encodeURIComponent(`/messages${initialConversationId?`?conversation=${encodeURIComponent(initialConversationId)}`:""}`)}`);
  redirect(`/profile?tab=messages${initialConversationId?`&conversation=${encodeURIComponent(initialConversationId)}`:""}`);
}
