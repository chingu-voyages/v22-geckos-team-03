import { NextResponse } from "next/server";
import { resolveCurrentUser } from "@/lib/auth";
import { getThreadData } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const parentId = Number(id);
    if (!Number.isInteger(parentId) || parentId <= 0) {
      return NextResponse.json(
        { error: "Invalid thread message ID" },
        { status: 400 }
      );
    }

    const user = await resolveCurrentUser();
    const data = await getThreadData(parentId, user.id);
    if (!data) {
      return NextResponse.json({ error: "Thread not found" }, { status: 404 });
    }

    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("GET /api/messages/[id]/thread error:", err);
    return NextResponse.json(
      { error: "Failed to load thread" },
      { status: 500 }
    );
  }
}
