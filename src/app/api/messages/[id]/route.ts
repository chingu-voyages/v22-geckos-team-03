import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { messages } from "@/db/schema";
import { resolveCurrentUser } from "@/lib/auth";
import { hydrateMessages } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

const patchMessageSchema = z.object({
  body: z.string().trim().min(1, "Message cannot be empty").max(4000).optional(),
  isPinned: z.boolean().optional(),
});

export async function PATCH(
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
    const parsed = patchMessageSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid update payload" },
        { status: 400 }
      );
    }

    const db = getDb();
    const user = await resolveCurrentUser();

    const existingRows = await db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    const now = new Date();
    const updates: Partial<typeof messages.$inferInsert> = {
      updatedAt: now,
    };

    if (parsed.data.body !== undefined) {
      if (existing.authorId !== user.id) {
        return NextResponse.json(
          { error: "You can only edit your own messages" },
          { status: 403 }
        );
      }
      updates.body = parsed.data.body;
      updates.editedAt = now;
    }

    if (parsed.data.isPinned !== undefined) {
      updates.isPinned = parsed.data.isPinned;
    }

    const [updated] = await db
      .update(messages)
      .set(updates)
      .where(eq(messages.id, messageId))
      .returning();

    const [hydrated] = await hydrateMessages([updated], user.id);
    return NextResponse.json({ message: hydrated });
  } catch (err) {
    console.error("PATCH /api/messages/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update message" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const messageId = Number(id);
    if (!Number.isInteger(messageId) || messageId <= 0) {
      return NextResponse.json({ error: "Invalid message ID" }, { status: 400 });
    }

    const db = getDb();
    const user = await resolveCurrentUser();

    const existingRows = await db
      .select()
      .from(messages)
      .where(eq(messages.id, messageId))
      .limit(1);

    const existing = existingRows[0];
    if (!existing) {
      return NextResponse.json({ error: "Message not found" }, { status: 404 });
    }

    if (existing.authorId !== user.id) {
      return NextResponse.json(
        { error: "You can only delete your own messages" },
        { status: 403 }
      );
    }

    await db.delete(messages).where(eq(messages.id, messageId));

    if (existing.parentId !== null) {
      await db
        .update(messages)
        .set({ updatedAt: new Date() })
        .where(eq(messages.id, existing.parentId));
    }

    return NextResponse.json({ deleted: true, id: messageId });
  } catch (err) {
    console.error("DELETE /api/messages/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete message" },
      { status: 500 }
    );
  }
}
