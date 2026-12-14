import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { messages, pollVotes } from "@/db/schema";
import { resolveCurrentUser } from "@/lib/auth";
import { hydrateMessages } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

const voteSchema = z.object({
  optionIndex: z.number().int().min(0).max(10),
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
    const parsed = voteSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid poll option" },
        { status: 400 }
      );
    }

    const db = getDb();
    const user = await resolveCurrentUser();

    const msgRows = await db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);

    const msg = msgRows[0];
    if (!msg || msg.kind !== "poll" || !msg.metadataJson?.options) {
      return NextResponse.json({ error: "Poll not found" }, { status: 404 });
    }

    if (parsed.data.optionIndex >= msg.metadataJson.options.length) {
      return NextResponse.json(
        { error: "Option out of range" },
        { status: 400 }
      );
    }

    await db
      .insert(pollVotes)
      .values({
        messageId,
        userId: user.id,
        optionIndex: parsed.data.optionIndex,
      })
      .onConflictDoUpdate({
        target: [pollVotes.messageId, pollVotes.userId],
        set: {
          optionIndex: parsed.data.optionIndex,
          createdAt: new Date(),
        },
      });

    const [updatedMsg] = await db
      .update(messages)
      .set({ updatedAt: new Date() })
      .where(eq(messages.id, messageId))
      .returning();

    const [hydrated] = await hydrateMessages([updatedMsg], user.id);

    return NextResponse.json({ message: hydrated });
  } catch (err) {
    console.error("POST /api/messages/[id]/poll error:", err);
    return NextResponse.json(
      { error: "Failed to record vote" },
      { status: 500 }
    );
  }
}
