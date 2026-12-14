import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { channels, messages } from "@/db/schema";
import { resolveCurrentUser } from "@/lib/auth";
import { listChannelSummaries } from "@/lib/chat-queries";
import { slugifyChannel } from "@/lib/utils";

export const dynamic = "force-dynamic";

const createChannelSchema = z.object({
  name: z.string().trim().min(1, "Channel name is required").max(48),
  description: z.string().trim().max(240).optional().default(""),
  icon: z
    .enum(["hash", "rocket", "palette", "coffee", "terminal", "megaphone", "sparkles"])
    .optional()
    .default("hash"),
});

export async function GET() {
  try {
    const list = await listChannelSummaries();
    return NextResponse.json({ channels: list });
  } catch (err) {
    console.error("GET /api/channels error:", err);
    return NextResponse.json(
      { error: "Failed to load channels" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = createChannelSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid channel input" },
        { status: 400 }
      );
    }

    const slug = slugifyChannel(parsed.data.name);
    if (!slug) {
      return NextResponse.json(
        { error: "Channel name must contain letters or numbers" },
        { status: 400 }
      );
    }

    const db = getDb();
    const user = await resolveCurrentUser();

    const existing = await db
      .select()
      .from(channels)
      .where(eq(channels.slug, slug))
      .limit(1);

    if (existing[0]) {
      return NextResponse.json(
        { error: `Channel #${slug} already exists` },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(channels)
      .values({
        slug,
        name: slug,
        description: parsed.data.description,
        icon: parsed.data.icon,
        createdBy: user.id,
        isDefault: false,
      })
      .returning();

    // Seed a crisp system welcome message in the newly created channel
    await db.insert(messages).values({
      channelId: created.id,
      authorId: user.id,
      body: `Created #${created.slug}${
        created.description ? ` — ${created.description}` : ""
      }`,
      kind: "system",
      metadataJson: null,
    });

    const allChannels = await listChannelSummaries();
    const createdSummary =
      allChannels.find((c) => c.id === created.id) ?? {
        id: created.id,
        slug: created.slug,
        name: created.name,
        description: created.description,
        icon: created.icon,
        isDefault: created.isDefault,
        messageCount: 1,
        latestMessageAt: created.createdAt.toISOString(),
        createdAt: created.createdAt.toISOString(),
      };

    return NextResponse.json(
      { channel: createdSummary, channels: allChannels },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/channels error:", err);
    return NextResponse.json(
      { error: "Failed to create channel" },
      { status: 500 }
    );
  }
}
