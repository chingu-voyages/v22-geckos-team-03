import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { chatUsers } from "@/db/schema";
import { setSessionCookie, toPublicUser } from "@/lib/auth";
import { listRosterUsers } from "@/lib/chat-queries";
import { AVATAR_PALETTE, slugifyHandle } from "@/lib/utils";

export const dynamic = "force-dynamic";

const registerSchema = z.object({
  displayName: z.string().trim().min(2, "Display name must be at least 2 characters").max(60),
  handle: z.string().trim().min(2, "Handle must be at least 2 characters").max(36),
  email: z.email("Please enter a valid email address").max(160),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  roleTitle: z.string().trim().max(60).optional().default("Member"),
  avatarColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
});

export async function POST(request: Request) {
  try {
    const json = await request.json();
    const parsed = registerSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid signup details" },
        { status: 400 }
      );
    }

    const cleanHandle = slugifyHandle(parsed.data.handle);
    if (cleanHandle.length < 2) {
      return NextResponse.json(
        { error: "Handle must contain at least 2 letters or numbers" },
        { status: 400 }
      );
    }

    const cleanEmail = parsed.data.email.trim().toLowerCase();
    const db = getDb();

    const conflict = await db
      .select({ id: chatUsers.id, email: chatUsers.email, handle: chatUsers.handle })
      .from(chatUsers)
      .where(or(eq(chatUsers.email, cleanEmail), eq(chatUsers.handle, cleanHandle)))
      .limit(1);

    if (conflict[0]) {
      const msg =
        conflict[0].email === cleanEmail
          ? "An account with this email already exists"
          : `Handle @${cleanHandle} is already taken`;
      return NextResponse.json({ error: msg }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const avatarColor =
      parsed.data.avatarColor ??
      AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

    const [created] = await db
      .insert(chatUsers)
      .values({
        handle: cleanHandle,
        displayName: parsed.data.displayName,
        roleTitle: parsed.data.roleTitle || "Member",
        email: cleanEmail,
        passwordHash,
        avatarColor,
        statusEmoji: "✨",
        statusText: "Just joined",
        presence: "online",
        isDemo: false,
        isGuest: false,
        lastSeenAt: new Date(),
      })
      .returning();

    await setSessionCookie(created.id);
    const roster = await listRosterUsers();
    return NextResponse.json(
      { user: toPublicUser(created), roster },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/auth/register error:", err);
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 }
    );
  }
}
