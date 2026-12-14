import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { messageReactions, messages } from "@/db/schema";
import { resolveCurrentUser } from "@/lib/auth";
import { hydrateMessages } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

const reactionSchema = z.object({
  emoji: z.string().trim().min(1).max(16),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const messageId = Number(id);
    if (!Number.isInteger(messageId) || messageId <= 0) {
      return NextResponse.json({ error: "Invalid message ID" }, { status: 400 });
    }

    const json = await request.json();
    const parsed = reactionSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid emoji" }, { status: 400 });
    }

    const db = getDb();
    const user = await resolveCurrentUser();

    const msgRows = await db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);

    if (!msgRows[0]) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const existing = await db
      .select()
      .from(messageReactions)
      .where(
        and(
          eq(messageReactions.messageId, messageId),
          eq(messageReactions.userId, user.id),
          eq(messageReactions.emoji, parsed.data.emoji)
        )
      )
      .limit(1);

    let toggledOn = true;
    if (existing[0]) {
      await db
        .delete(messageReactions)
        .where(eq(messageReactions.id, existing[0].id));
      toggledOn = false;
    } else {
      await db
        .insert(messageReactions)
        .values({
          messageId,
          userId: user.id,
          emoji: parsed.data.emoji,
        })
        .onConflictDoNothing();
    }

    const [updatedMsg] = await db
      .update(messages)
      .set({ updatedAt: new Date() })
      .where(eq(messages.id, messageId))
      .returning();

    const [hydrated] = await hydrateMessages([updatedMsg], user.id);

    return NextResponse.json({ toggledOn, message: hydrated });
  } catch (err) {
    console.error("POST /api/messages/[id]/reactions error:", err);
    return NextResponse.json(
      { error: "Failed to toggle reaction" },
      { status: 500 }
    );
  }
}
