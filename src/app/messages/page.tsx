import { redirect } from "next/navigation";
import { getCurrentUser } from "../../lib/session";

export default async function MessagesPage({ searchParams }: { searchParams: Promise<{ conversation?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/signup?next=%2Fmessages");
  const { conversation } = await searchParams;
  const initialConversationId = typeof conversation === "string" && conversation.length <= 100 ? conversation : "";
  redirect(`/profile?tab=messages${initialConversationId?`&conversation=${encodeURIComponent(initialConversationId)}`:""}`);
}
