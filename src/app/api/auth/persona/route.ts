import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatUsers } from "@/db/schema";
import { setSessionCookie, toPublicUser } from "@/lib/auth";
import { listRosterUsers } from "@/lib/chat-queries";

export const dynamic = "force-dynamic";

const personaSchema = z.object({
  userId: z.number().int().positive().optional(),
  handle: z.string().trim().min(1).optional(),
});

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = personaSchema.safeParse(json);
    if (!parsed.success || (!parsed.data.userId && !parsed.data.handle)) {
      return NextResponse.json(
        { error: "Specify userId or handle for demo persona" },
        { status: 400 }
      );
    }

    const db = getDb();
    const condition = parsed.data.userId
      ? and(eq(chatUsers.id, parsed.data.userId), eq(chatUsers.isDemo, true))
      : and(
          eq(chatUsers.handle, parsed.data.handle!.toLowerCase()),
          eq(chatUsers.isDemo, true)
        );

    const found = await db.select().from(chatUsers).where(condition).limit(1);
    const persona = found[0];
    if (!persona) {
      return NextResponse.json(
        { error: "Demo persona not found" },
        { status: 404 }
      );
    }

    const [updated] = await db
      .update(chatUsers)
      .set({ lastSeenAt: new Date() })
      .where(eq(chatUsers.id, persona.id))
      .returning();

    await setSessionCookie(updated.id);
    const roster = await listRosterUsers();
    return NextResponse.json({ user: toPublicUser(updated), roster });
  } catch (err) {
    console.error("POST /api/auth/persona error:", err);
    return NextResponse.json(
      { error: "Failed to switch persona" },
      { status: 500 }
    );
  }
}
