import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatUsers } from "@/db/schema";
import {
  DEFAULT_GUEST_HANDLE,
  resolveCurrentUser,
  setSessionCookie,
  toPublicUser,
} from "@/lib/auth";
import { listRosterUsers } from "@/lib/chat-queries";
import { slugifyHandle } from "@/lib/utils";

export const dynamic = "force-dynamic";

const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  statusEmoji: z.string().trim().min(1).max(12).optional(),
  statusText: z.string().trim().max(64).optional(),
  presence: z.enum(["online", "focus", "away"]).optional(),
  avatarColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

export async function GET() {
  try {
    const [user, roster] = await Promise.all([
      resolveCurrentUser(),
      listRosterUsers(),
    ]);
    return NextResponse.json(
      {
        user: toPublicUser(user),
        demoPersonas: roster.filter((u) => u.isDemo),
        roster,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json(
      { error: "Failed to load session" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const json = await request.json();
    const parsed = updateProfileSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid profile data" },
        { status: 400 }
      );
    }

    const db = getDb();
    const current = await resolveCurrentUser();
    const now = new Date();

    // If modifying displayName on the default shared guest, mint a dedicated guest profile
    // so this visitor's custom guest handle persists cleanly without mutating the shared demo guest.
    if (
      current.handle === DEFAULT_GUEST_HANDLE &&
      parsed.data.displayName &&
      parsed.data.displayName !== current.displayName
    ) {
      const baseSlug = slugifyHandle(parsed.data.displayName) || "guest";
      const suffix = Math.random().toString(36).slice(2, 6);
      const uniqueHandle = `${baseSlug}-${suffix}`.slice(0, 44);

      const [created] = await db
        .insert(chatUsers)
        .values({
          handle: uniqueHandle,
          displayName: parsed.data.displayName,
          roleTitle: "Guest",
          avatarColor: parsed.data.avatarColor ?? current.avatarColor,
          statusEmoji: parsed.data.statusEmoji ?? current.statusEmoji,
          statusText: parsed.data.statusText ?? current.statusText,
          presence: parsed.data.presence ?? current.presence,
          isDemo: false,
          isGuest: true,
          lastSeenAt: now,
        })
        .returning();

      await setSessionCookie(created.id);
      const roster = await listRosterUsers();
      return NextResponse.json({ user: toPublicUser(created), roster });
    }

    const [updated] = await db
      .update(chatUsers)
      .set({
        displayName: parsed.data.displayName ?? current.displayName,
        statusEmoji: parsed.data.statusEmoji ?? current.statusEmoji,
        statusText:
          parsed.data.statusText !== undefined
            ? parsed.data.statusText
            : current.statusText,
        presence: parsed.data.presence ?? current.presence,
        avatarColor: parsed.data.avatarColor ?? current.avatarColor,
        lastSeenAt: now,
      })
      .where(eq(chatUsers.id, current.id))
      .returning();

    await setSessionCookie(updated.id);
    const roster = await listRosterUsers();
    return NextResponse.json({ user: toPublicUser(updated), roster });
  } catch (err) {
    console.error("PATCH /api/auth/me error:", err);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
