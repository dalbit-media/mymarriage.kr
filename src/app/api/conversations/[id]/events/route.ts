import { NextResponse } from "next/server";
import { getDatabase } from "../../../../../lib/database";
import { getConversationForUser } from "../../../../../lib/messaging";
import { getMembershipStatus } from "../../../../../lib/membership";
import { getCurrentUser } from "../../../../../lib/session";

type RouteContext = { params: Promise<{ id: string }> };

export const runtime = "nodejs";

export async function GET(request: Request, { params }: RouteContext) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (!getMembershipStatus(user.id).active) return NextResponse.json({ error: "멤버십 회원만 대화를 이용할 수 있습니다." }, { status: 403 });
  const database = getDatabase();
  if (!getConversationForUser(database, id, user.id)) return NextResponse.json({ error: "대화를 찾을 수 없습니다." }, { status: 404 });

  const encoder = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      let lastUpdate = "";
      let timer: ReturnType<typeof setTimeout> | undefined;
      const close = () => {
        if (closed) return;
        closed = true;
        if (timer) clearTimeout(timer);
        request.signal.removeEventListener("abort", close);
        controller.close();
      };
      stop = close;
      const poll = () => {
        if (closed) return;
        try {
          const conversation = getConversationForUser(database, id, user.id);
          if (!conversation) {
            controller.enqueue(encoder.encode("event: unavailable\ndata: {}\n\n"));
            close();
            return;
          }
          const reads = database.prepare("SELECT user_id, last_read_at FROM conversation_members WHERE conversation_id = ? ORDER BY user_id")
            .all(id) as { user_id: string; last_read_at: string | null }[];
          const signature = JSON.stringify([conversation.updated_at, ...reads.map((read) => [read.user_id, read.last_read_at])]);
          if (signature !== lastUpdate) {
            lastUpdate = signature;
            controller.enqueue(encoder.encode(`event: sync\ndata: ${JSON.stringify({
              updatedAt: conversation.updated_at,
              leftByUserId: conversation.left_by_user_id,
              blockedByUserId: conversation.blocked_by_user_id,
            })}\n\n`));
          } else {
            controller.enqueue(encoder.encode(": keep-alive\n\n"));
          }
          timer = setTimeout(poll, 1200);
        } catch (error) {
          console.error("Could not poll conversation updates", error);
          close();
        }
      };
      request.signal.addEventListener("abort", close, { once: true });
      poll();
    },
    cancel() {
      stop();
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
    },
  });
}
