import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatUsers, messages } from "@/db/schema";
import { resolveCurrentUser } from "@/lib/auth";
import {
  getChannelByIdOrSlug,
  getChannelMessagesFull,
  getChannelMessagesIncremental,
  hydrateMessages,
  listChannelSummaries,
  listRosterUsers,
} from "@/lib/chat-queries";
import { parseComposerInput } from "@/lib/slash";

export const dynamic = "force-dynamic";

const sendMessageSchema = z.object({
  body: z.string().min(1, "Message cannot be empty").max(4000),
  parentId: z.number().int().positive().nullable().optional(),
});

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const channel = await getChannelByIdOrSlug(id);
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    const user = await resolveCurrentUser();
    const url = new URL(request.url);
    const afterParam = url.searchParams.get("after");
    const sinceParam = url.searchParams.get("since");
    const threadIdParam = url.searchParams.get("threadId");
    const threadAfterParam = url.searchParams.get("threadAfter");

    if (afterParam !== null) {
      const afterId = Number(afterParam);
      if (!Number.isFinite(afterId) || afterId < 0) {
        return NextResponse.json(
          { error: "Invalid after cursor" },
          { status: 400 }
        );
      }

      const threadId =
        threadIdParam && /^\d+$/.test(threadIdParam)
          ? Number(threadIdParam)
          : null;
      const threadAfterId =
        threadAfterParam && /^\d+$/.test(threadAfterParam)
          ? Number(threadAfterParam)
          : 0;

      const delta = await getChannelMessagesIncremental({
        channel,
        viewerUserId: user.id,
        afterId,
        sinceIso: sinceParam,
        threadId,
        threadAfterId,
      });

      return NextResponse.json(delta, {
        headers: { "Cache-Control": "no-store" },
      });
    }

    const [full, channelList, roster] = await Promise.all([
      getChannelMessagesFull(channel, user.id),
      listChannelSummaries(),
      listRosterUsers(),
    ]);

    return NextResponse.json(
      {
        channelId: channel.id,
        channelSlug: channel.slug,
        messages: full.messages,
        existingIds: full.messages.map((m) => m.id),
        latestId: full.latestId,
        syncCursor: full.syncCursor,
        channels: channelList,
        roster,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/channels/[id]/messages error:", err);
    return NextResponse.json(
      { error: "Failed to fetch messages" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const channel = await getChannelByIdOrSlug(id);
    if (!channel) {
      return NextResponse.json({ error: "Channel not found" }, { status: 404 });
    }

    const json = await request.json();
    const parsed = sendMessageSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid message" },
        { status: 400 }
      );
    }

    const interpreted = parseComposerInput(parsed.data.body);
    if (interpreted.error) {
      return NextResponse.json({ error: interpreted.error }, { status: 400 });
    }

    const db = getDb();
    const user = await resolveCurrentUser();
    const parentId = parsed.data.parentId ?? null;

    if (parentId !== null) {
      const parentCheck = await db
        .select({ id: messages.id })
        .from(messages)
        .where(
          and(eq(messages.id, parentId), eq(messages.channelId, channel.id))
        )
        .limit(1);
      if (!parentCheck[0]) {
        return NextResponse.json(
          { error: "Parent message not found in this channel" },
          { status: 404 }
        );
      }
    }

    const now = new Date();
    const [inserted] = await db
      .insert(messages)
      .values({
        channelId: channel.id,
        authorId: user.id,
        parentId,
        body: interpreted.body,
        kind: interpreted.kind,
        metadataJson: interpreted.metadata,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    // Touch user lastSeenAt and bump parent updatedAt if thread reply
    await Promise.all([
      db
        .update(chatUsers)
        .set({ lastSeenAt: now })
        .where(eq(chatUsers.id, user.id)),
      parentId !== null
        ? db
            .update(messages)
            .set({ updatedAt: now })
            .where(eq(messages.id, parentId))
        : Promise.resolve(),
    ]);

    const [hydrated] = await hydrateMessages([inserted], user.id, channel.slug);

    return NextResponse.json({ message: hydrated }, { status: 201 });
  } catch (err) {
    console.error("POST /api/channels/[id]/messages error:", err);
    return NextResponse.json(
      { error: "Failed to send message" },
      { status: 500 }
    );
  }
}
